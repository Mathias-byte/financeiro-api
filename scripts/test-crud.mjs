import 'dotenv/config';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';

const base = (
  process.env.API_URL ||
  'http://localhost:7523/condominio/financeiro'
).replace(/\/+$/, '');


const apiUrl = new URL(base);

if (
  !['localhost', '127.0.0.1', '[::1]'].includes(apiUrl.hostname) ||
  process.env.NODE_ENV === 'production' ||
  process.env.ALLOW_LOCAL_CRUD_TEST !== 'true'
) {
  throw new Error(
    'Os testes CRUD exigem um ambiente local autorizado.'
  );
}

const secret = process.env.JWT_SECRET;

if (!secret) {
  throw new Error('JWT_SECRET não configurado.');
}

const token = jwt.sign(
  { role: 'SINDICO' },
  secret,
  {
    algorithm: 'HS256',
    expiresIn: '15m'
  }
);

const created = [];

async function req(
  method,
  path,
  body,
  expected,
  authToken = token
) {
  const response = await fetch(base + path, {
  method,
  redirect: 'error',
  headers: {
      'Content-Type': 'application/json',
      ...(authToken
        ? { Authorization: `Bearer ${authToken}` }
        : {})
    },
    ...(body === undefined
      ? {}
      : { body: JSON.stringify(body) })
  });

  const text = await response.text();

  assert.equal(
    response.status,
    expected,
    `${method} ${path}: ${text}`
  );

  return text ? JSON.parse(text) : null;
}
  async function add(resource, data) {
  const item = await req(
    'POST',
    '/' + resource,
    { ...data, status: 1 },
    201
  );

  created.push([resource, item.id]);
  return item;
}


try {
  for (const resource of [
    'cobrancas',
    'boletos',
    'pagamentos',
    'receitas',
    'despesas'
  ]) {
    await req(
      'GET',
      '/' + resource,
      undefined,
      401,
      null
    );

    await req(
      'GET',
      '/' + resource,
      undefined,
      401,
      'token-invalido'
    );
  }

  const imovelId = Math.floor(Math.random() * 2000000000) + 1;

  const charge = { imovelId, competencia: '2099-01-01', valor: 500, vencimento: '2099-01-10' };
  const c = await add('cobrancas', charge);
  await req('POST', '/cobrancas', charge, 409);
  await req('POST', '/cobrancas', { ...charge, valor: -1 }, 400);
  await req('POST', '/cobrancas', { ...charge, competencia: '2099-02-30' }, 400);
  await req('POST', '/cobrancas', { ...charge, extra: true }, 400);
  await req('PATCH', '/cobrancas/' + c.id, { valor: null }, 400);
  await req('GET', '/cobrancas?limit=0', undefined, 400);
  const b = await add('boletos', { cobrancaId: c.id });
  const boletoDuplicado = await req(
  'POST',
  '/boletos',
  { cobrancaId: c.id },
  201
);

assert.equal(boletoDuplicado.id, b.id);
  const p = await add('pagamentos', { cobrancaId: c.id, valorPago: 100, dataPagamento: '2026-10-06T12:00:00Z', formaPagamento: 'PIX' });

const cobrancaPendente = await req(
  'GET',
  '/cobrancas/' + c.id,
  undefined,
  200
);

assert.equal(cobrancaPendente.situacao, 'PENDENTE');

await req(
  'PATCH',
  '/pagamentos/' + p.id,
  { valorPago: 500 },
  200
);

const cobrancaPaga = await req(
  'GET',
  '/cobrancas/' + c.id,
  undefined,
  200
);

assert.equal(cobrancaPaga.situacao, 'PAGO');

await req(
  'PATCH',
  '/pagamentos/' + p.id,
  { valorPago: 100 },
  200
);

const cobrancaRecalculada = await req(
  'GET',
  '/cobrancas/' + c.id,
  undefined,
  200
);

assert.equal(cobrancaRecalculada.situacao, 'PENDENTE');


const tokenMorador = jwt.sign(
  {
    role: 'MORADOR',
    imovelIds: [imovelId]
  },
  secret,
  {
    algorithm: 'HS256',
    expiresIn: '15m'
  }
);

for (const [resource, item] of [
  ['cobrancas', c],
  ['boletos', b],
  ['pagamentos', p]
]) {
  await req(
    'GET',
    `/${resource}/${item.id}`,
    undefined,
    200,
    tokenMorador
  );

  await req(
    'PATCH',
    `/${resource}/${item.id}`,
    {},
    403,
    tokenMorador
  );

  await req(
    'DELETE',
    `/${resource}/${item.id}`,
    undefined,
    403,
    tokenMorador
  );
}

for (const resource of ['receitas', 'despesas']) {
  await req(
    'GET',
    '/' + resource,
    undefined,
    403,
    tokenMorador
  );
}


const tokenOutroMorador = jwt.sign(
  {
    role: 'MORADOR',
    imovelIds: [imovelId + 1]
  },
  secret,
  {
    algorithm: 'HS256',
    expiresIn: '15m'
  }
);

for (const [resource, item] of [
  ['cobrancas', c],
  ['boletos', b],
  ['pagamentos', p]
]) {
  await req(
    'GET',
    `/${resource}/${item.id}`,
    undefined,
    404,
    tokenOutroMorador
  );
}


for (const [resource, item] of [
  ['cobrancas', c],
  ['boletos', b],
  ['pagamentos', p]
]) {
  const listaPermitida = await req(
    'GET',
    `/${resource}?status=1&limit=500`,
    undefined,
    200,
    tokenMorador
  );

  assert(
    listaPermitida.data.some(
      registro => registro.id === item.id
    )
  );

  const listaBloqueada = await req(
    'GET',
    `/${resource}?imovelId=${imovelId}&status=1&limit=500`,
    undefined,
    200,
    tokenOutroMorador
  );

  assert(
    !listaBloqueada.data.some(
      registro => registro.id === item.id
    )
  );
}

  const r = await add('receitas', { descricao: 'Teste', valor: 200, data: '2026-10-06' });
  const d = await add('despesas', { descricao: 'Teste', valor: 50, data: '2026-10-06' });
  for (const [resource, item, patch, key] of [
    ['cobrancas', c, { descricao: 'Atualizada' }, 'descricao'],
    ['boletos', b, { codigoBarras: 'TESTE' }, 'codigoBarras'],
    ['pagamentos', p, { observacao: 'Atualizada' }, 'observacao'],
    ['receitas', r, { descricao: 'Atualizada' }, 'descricao'],
    ['despesas', d, { descricao: 'Atualizada' }, 'descricao'],
  ]) {
    const listagem = await req(
      'GET',
      `/${resource}?page=1&limit=10`,
    undefined,
    200
);

assert(Array.isArray(listagem.data));
assert.equal(typeof listagem.total, 'number');
    assert.equal((await req('GET', `/${resource}/${item.id}`, undefined, 200)).id, item.id);
    assert.equal((await req('PATCH', `/${resource}/${item.id}`, patch, 200))[key], patch[key]);
  }

await req(
  'DELETE',
  '/cobrancas/' + c.id,
  undefined,
  204
);

const cobrancaExcluida = await req(
  'GET',
  '/cobrancas/' + c.id,
  undefined,
  200
);

assert.equal(cobrancaExcluida.status, 0);

const boletoPreservado = await req(
  'GET',
  '/boletos/' + b.id,
  undefined,
  200
);

assert.equal(boletoPreservado.status, 1);

const pagamentoPreservado = await req(
  'GET',
  '/pagamentos/' + p.id,
  undefined,
  200
);

assert.equal(pagamentoPreservado.status, 1);

  for (const [resource, item] of [['receitas', r], ['despesas', d]]) {
    await req('DELETE', `/${resource}/${item.id}`, undefined, 204);
    const registroExcluido = await req(
  'GET',
  `/${resource}/${item.id}`,
  undefined,
  200
);

assert.equal(registroExcluido.status, 0);
  }
  // Exclusão direta dos recursos dependentes em uma segunda cobrança.
  const c2 = await add('cobrancas', { ...charge, competencia: '2099-02-01' });
  for (const [resource, body] of [['boletos', { cobrancaId: c2.id }], ['pagamentos', { cobrancaId: c2.id, valorPago: 10, dataPagamento: '2026-10-06T12:00:00Z', formaPagamento: 'PIX' }]]) {
    const item = await add(resource, body);
    await req('DELETE', `/${resource}/${item.id}`, undefined, 204);
    const registroExcluido = await req(
  'GET',
  `/${resource}/${item.id}`,
  undefined,
  200
);

assert.equal(registroExcluido.status, 0);
  }

const cobrancaInexistenteId = 4294967295;

await req(
  'GET',
  '/cobrancas/' + cobrancaInexistenteId,
  undefined,
  404
);

await req(
  'POST',
  '/pagamentos',
  {
    cobrancaId: cobrancaInexistenteId,
    valorPago: 10,
    dataPagamento: '2026-10-06T12:00:00Z',
    formaPagamento: 'PIX',
    status: 1
  },
  400
);

  console.log(
  'OK: cinco CRUDs, autenticação JWT, permissões, filtros, paginação, exclusão lógica, recálculo, validação, conflito e FK.'
);

} finally {
  for (const [resource, id] of created.reverse()) {
    try {
      await req(
        'DELETE',
        `/${resource}/${id}`,
        undefined,
        204
      );
    } catch (error) {
      console.error(
        `Erro na limpeza de ${resource}/${id}:`,
        error.message
      );

      process.exitCode = 1;
    }
  }
}
