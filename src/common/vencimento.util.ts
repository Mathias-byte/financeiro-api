export function inicioDiaAtual(): Date {
  const agora = new Date();

  const partes = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(agora);

  const ano = Number(
    partes.find(p => p.type === 'year')?.value
  );

  const mes = Number(
    partes.find(p => p.type === 'month')?.value
  );

  const dia = Number(
    partes.find(p => p.type === 'day')?.value
  );

  return new Date(Date.UTC(ano, mes - 1, dia));
}

export function estaVencida(vencimento: Date): boolean {
  return vencimento < inicioDiaAtual();
}