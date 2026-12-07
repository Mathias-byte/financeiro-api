import {
  describe,
  it,
  expect,
  afterEach,
  vi,
} from 'vitest';

import {
  inicioDiaAtual,
  estaVencida,
} from './vencimento.util';

describe('Vencimento - horário de Brasília', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('deve considerar a data de Brasília antes da meia-noite', () => {
    vi.useFakeTimers();
    vi.setSystemTime(
      new Date('2026-12-07T02:59:59Z'),
    );

    expect(inicioDiaAtual()).toEqual(
      new Date('2026-12-06T00:00:00Z'),
    );

    expect(
      estaVencida(new Date('2026-12-06')),
    ).toBe(false);
  });

  it('deve considerar a cobrança vencida após a meia-noite de Brasília', () => {
    vi.useFakeTimers();
    vi.setSystemTime(
      new Date('2026-12-07T03:00:00Z'),
    );

    expect(inicioDiaAtual()).toEqual(
      new Date('2026-12-07T00:00:00Z'),
    );

    expect(
      estaVencida(new Date('2026-12-06')),
    ).toBe(true);
  });

  it('deve preservar cobranças que vencem hoje', () => {
    vi.useFakeTimers();
    vi.setSystemTime(
      new Date('2026-12-07T15:00:00Z'),
    );

    expect(
      estaVencida(new Date('2026-12-07')),
    ).toBe(false);
  });

  it('deve preservar cobranças com vencimento futuro', () => {
    vi.useFakeTimers();
    vi.setSystemTime(
      new Date('2026-12-07T15:00:00Z'),
    );

    expect(
      estaVencida(new Date('2026-12-08')),
    ).toBe(false);
  });
});