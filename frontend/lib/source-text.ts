// The indexed PDF contains a personalized distribution footer. Preserve the
// engineering passage and omit only this footer from the local interface.
export function omitDistributionFooter(text: string): string {
  return text.replace(
    /Free\s+Standard\s+provided\s+by\s+BIS\s+via\s+BSB\s+Edge\s+Private\s+Limited(?:[^\n]*?\([^()\n]*@[^()\n]*\)(?:[ \t]*(?:\d{1,3}\.){3}\d{1,3}\.?)?|[^\n]*)/gi,
    "[Distribution footer omitted]",
  );
}
