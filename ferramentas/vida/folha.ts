/** Papel de mentira: no Node as placas e os letreiros se pintam nele, e ninguém os vê. */
export function folhaDeMentira(): void {
  const nada: unknown = new Proxy(() => undefined, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'length' ? 0 : nada), apply: () => nada, set: () => true });
  Object.assign(globalThis, { document: { createElement: () => ({ width: 1, height: 1, getContext: () => nada, style: {} }), createElementNS: () => ({ style: {} }) } });
}
