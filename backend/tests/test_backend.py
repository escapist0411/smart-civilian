"""Offline regression tests: no writes to the real index and no provider calls."""
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import AsyncMock, patch

import httpx
from fastapi.testclient import TestClient
from langchain_core.documents import Document

import main
import rag_chain as rag
from config import PROJECT_ROOT, settings
from errors import BackendError
from retriever import Retriever

CHUNKS = [{"source": "IS 456:2000", "page": 49, "text": "26.5.2.1 Minimum reinforcement in slabs.",
           "score": 0.7, "distance": 0.4, "clause": None}]


class ApiTests(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(main.app)

    def test_validation(self):
        for path in ('/api/chat', '/api/chat/sync'):
            for body, expected in [({}, 422), ({'message': 1}, 422), ({'message': ' '}, 400),
                                   ({'message': 'x' * 4001}, 422), ({'message': ''}, 400)]:
                self.assertEqual(self.client.post(path, json=body).status_code, expected)

    def test_json_provider_failure(self):
        with patch('main.query_rag', AsyncMock(side_effect=BackendError('provider_unavailable', 'Unavailable', 502))):
            response = self.client.post('/api/chat/sync', json={'message': 'slab'})
            self.assertEqual(response.status_code, 502)
            self.assertEqual(response.json()['detail']['code'], 'provider_unavailable')

    def test_cors(self):
        for origin, expected in [('http://localhost:3000', 200), ('https://untrusted.invalid', 400)]:
            response = self.client.options('/api/chat', headers={'Origin': origin,
                'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'content-type'})
            self.assertEqual(response.status_code, expected)

    def test_health_failure(self):
        with patch('main.get_retriever', side_effect=RuntimeError('private detail')):
            response = self.client.get('/health')
            self.assertEqual(response.status_code, 503)
            self.assertNotIn('private detail', response.text)


class RetrievalTests(unittest.TestCase):
    def test_missing_database_does_not_create_it(self):
        with tempfile.TemporaryDirectory() as d, patch.object(settings, 'CHROMA_PATH', str(Path(d)/'missing')):
            with self.assertRaises(RuntimeError):
                Retriever()
            self.assertFalse((Path(d)/'missing').exists())

    def test_unfamiliar_sources_top_k_dedup_and_distance(self):
        from unittest.mock import Mock
        retriever = Retriever.__new__(Retriever)
        retriever.db = Mock()
        retriever.db._collection.count.return_value = 10
        doc = Document(page_content='Slab research evidence', metadata={'source': 'New research title', 'page': 7})
        distant = Document(page_content='Unrelated', metadata={'source': 'Other', 'page': 1})
        retriever.db.similarity_search_with_score.return_value = [(doc, 0.2), (doc, 0.2), (distant, 1.9)]
        with patch.object(settings, 'TOP_K', 1):
            result = retriever.retrieve_balanced('research')
        self.assertEqual(len(result), 1)
        self.assertEqual(result[0]['source'], 'New research title')
        self.assertEqual(result[0]['distance'], 0.2)
        self.assertIsNone(result[0]['clause'])
        self.assertNotIn('filter', retriever.db.similarity_search_with_score.call_args.kwargs)
        retriever.db.similarity_search_with_score.side_effect = RuntimeError('db failure')
        with self.assertRaises(RuntimeError):
            retriever.retrieve_balanced('research')

    def test_absolute_paths(self):
        self.assertTrue(Path(settings.CHROMA_PATH).is_absolute())
        self.assertEqual(Path(settings.CHROMA_PATH), PROJECT_ROOT/'chroma_db')
        self.assertTrue(Path(settings.PDF_PATH).is_absolute())


class GenerationTests(unittest.IsolatedAsyncioTestCase):
    async def events(self):
        return [json.loads(event.removeprefix('data: ').strip()) async for event in rag.query_rag_stream('slab')]

    async def test_empty_context_does_not_call_model(self):
        with patch('rag_chain.retrieve_context', AsyncMock(return_value=[])), patch('rag_chain._query_with_ollama', AsyncMock()) as model:
            result = await rag.query_rag('slab')
            self.assertEqual(result['answer'], rag.UNVERIFIED)
            events = await self.events()
            self.assertTrue(events[-1]['done'])
            self.assertEqual(events[-1]['sources'], [])
            model.assert_not_called()

    async def test_retrieval_error_terminal_event(self):
        with patch('rag_chain.retrieve_context', AsyncMock(side_effect=BackendError('retrieval_unavailable', 'Unavailable', 503))):
            events = await self.events()
            self.assertEqual(events[0]['error']['code'], 'retrieval_unavailable')
            self.assertEqual(events[-1]['success'], False)
            self.assertEqual(sum(bool(e.get('done')) for e in events), 1)

    async def run_provider(self, payload, status=200):
        real_client = httpx.AsyncClient
        transport = httpx.MockTransport(lambda request: httpx.Response(status, content=payload))
        with patch('rag_chain.retrieve_context', AsyncMock(return_value=CHUNKS)), \
             patch('rag_chain.httpx.AsyncClient', side_effect=lambda **kw: real_client(transport=transport)), \
             patch.object(settings, 'LLM_PROVIDER', 'ollama'):
            return await self.events()

    async def test_stream_success_and_citation(self):
        events = await self.run_provider(b'{"message":{"content":"[S1]"}}\n{"done":true}\n')
        self.assertIn('26.5.2.1', events[0]['token'])
        self.assertTrue(events[-1]['success'])
        self.assertEqual(events[-1]['sources'][0]['id'], 'S1')

    async def test_truncated_stream(self):
        events = await self.run_provider(b'{"message":{"content":"partial"}}\n')
        self.assertEqual(events[-2]['error']['code'], 'incomplete_stream')
        self.assertFalse(events[-1]['success'])

    async def test_missing_model(self):
        events = await self.run_provider(b'{"error":"model missing"}', 404)
        self.assertEqual(events[-2]['error']['code'], 'provider_unavailable')
        self.assertFalse(events[-1]['success'])

    async def test_provider_timeout(self):
        with patch('rag_chain.retrieve_context', AsyncMock(return_value=CHUNKS)), \
             patch('rag_chain._query_with_ollama', AsyncMock(side_effect=httpx.ReadTimeout('secret URL'))):
            with self.assertRaises(BackendError) as error:
                await rag.query_rag('slab')
            self.assertEqual(error.exception.status_code, 504)
            self.assertNotIn('secret', error.exception.message)

    def test_reference_guards(self):
        for answer in ['Clause 99.9.9 [S1]', 'Clause 26.5.2.1 [S9]', 'Use 99.9.9 [S1]',
                       'Clause 26.5.2.1 [S9, PDF page: 49]', 'Clause 26.5.2.1 [S1], PDF page 99']:
            self.assertEqual(rag.validate_answer(answer, CHUNKS).strip(), rag.UNVERIFIED)
        self.assertIn('26.5.2.1 Minimum reinforcement in slabs.', rag.validate_answer('[S1]', CHUNKS))
        self.assertEqual(rag.validate_answer('Unsupported paraphrase [S1]', CHUNKS).strip(), rag.UNVERIFIED)

    def test_illustration_not_verified(self):
        result = rag.build_visualization_payload('slab', '')
        self.assertTrue(result['illustrative'])
        self.assertFalse(result['verified_design'])
        self.assertIsNone(result['confidence'])
        result = rag.build_visualization_payload('slab d=120 mm', '')
        self.assertEqual(result['design_data']['effective_depth_mm'], 120)
        self.assertEqual(result['design_data']['overall_depth_mm'], 150)
