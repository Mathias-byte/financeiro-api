import 'dotenv/config';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';

const base = (
  process.env.API_URL ||
  'http://localhost:7523/condominio/financeiro'
).replace(/\/+$/, '');

const apiUrl = new URL(base);

assert.equal(apiUrl.port, '7524');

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
  {
    usuarioPerfil: 'SINDICO',
    usuarioId: 10,
    moradorId: null,
    imovelIds: []
  },
  secret,
  {
    algorithm: 'HS256',
    expiresIn: '15m'
  }
);

const created = [];

const recursos = [
  'cobrancas',
  'boletos',
  'pagamentos',
  'receitas',
  'despesas'
];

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

async function consultar(resource, id) {
  return req(
    'GET',
    `/${resource}/${id}`,
    undefined,
    200
  );
}

async function excluir(resource, id) {
  return req(
    'DELETE',
    `/${resource}/${id}`,
    undefined,
    204
  );
}

function gerarTokenMorador(imovelIds, outro = false) {
  return jwt.sign(
    {
      usuarioPerfil: 'MORADOR',
      usuarioId: outro ? 21 : 20,
      moradorId: outro ? 31 : 30,
      imovelIds
    },
    secret,
    {
      algorithm: 'HS256',
      expiresIn: '15m'
    }
  );
}

try {
  // Autenticação obrigatória.

  for (const resource of recursos) {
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

  console.log('OK: autenticação obrigatória.');

  const imovelId =
    Math.floor(Math.random() * 2000000000) + 1;

  const charge = {
    imovelId,
    competencia: '2099-01-01',
    valor: 500,
    vencimento: '2099-01-10'
  };

  const c = await add('cobrancas', charge);

  // Cobranças duplicadas.

  await req(
    'POST',
    '/cobrancas',
    charge,
    409
  );

  // Validação de dados.

  await req(
    'POST',
    '/cobrancas',
    { ...charge, valor: -1 },
    400
  );

  await req(
    'POST',
    '/cobrancas',
    { ...charge, competencia: '2099-02-30' },
    400
  );

  await req(
    'POST',
    '/cobrancas',
    { ...charge, extra: true },
    400
  );

  await req(
    'PATCH',
    '/cobrancas/' + c.id,
    { valor: null },
    400
  );

  await req(
    'GET',
    '/cobrancas?limit=0',
    undefined,
    400
  );

  console.log('OK: validação de dados.');

  // E.33 - Boletos duplicados.

  const b = await add('boletos', {
    cobrancaId: c.id
  });

  await req(
    'POST',
    '/boletos',
    { cobrancaId: c.id },
    409
  );

  console.log('OK: boleto duplicado retorna 409.');

  // Pagamento parcial e recálculo.

  const p = await add('pagamentos', {
    cobrancaId: c.id,
    valorPago: 100,
    dataPagamento: '2026-10-06T12:00:00Z',
    formaPagamento: 'PIX'
  });

  const cobrancaPendente = await consultar(
    'cobrancas',
    c.id
  );

  assert.equal(
    cobrancaPendente.situacao,
    'PENDENTE'
  );

  await req(
    'PATCH',
    '/pagamentos/' + p.id,
    { valorPago: 500 },
    200
  );

  const cobrancaPaga = await consultar(
    'cobrancas',
    c.id
  );

  assert.equal(cobrancaPaga.situacao, 'PAGO');

  await req(
    'PATCH',
    '/pagamentos/' + p.id,
    { valorPago: 100 },
    200
  );

  const cobrancaRecalculada = await consultar(
    'cobrancas',
    c.id
  );

  assert.equal(
    cobrancaRecalculada.situacao,
    'PENDENTE'
  );

  console.log('OK: recálculo de pagamentos.');

  // Permissões do morador.

  const tokenMorador = gerarTokenMorador([imovelId]);

  const tokenOutroMorador = gerarTokenMorador(
    [imovelId + 1],
    true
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

    await req(
      'GET',
      `/${resource}/${item.id}`,
      undefined,
      404,
      tokenOutroMorador
    );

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

  for (const resource of ['receitas', 'despesas']) {
    await req(
      'GET',
      '/' + resource,
      undefined,
      403,
      tokenMorador
    );
  }

  console.log('OK: permissões e escopo do morador.');

  // Receitas e despesas.

  const r = await add('receitas', {
    descricao: 'Teste',
    valor: 200,
    data: '2026-10-06'
  });

  const d = await add('despesas', {
    descricao: 'Teste',
    valor: 50,
    data: '2026-10-06'
  });

  // Consulta, paginação e atualização dos cinco CRUDs.

  for (const [resource, item, patch, key] of [
    [
      'cobrancas',
      c,
      { descricao: 'Atualizada' },
      'descricao'
    ],
    [
      'boletos',
      b,
      { codigoBarras: 'TESTE' },
      'codigoBarras'
    ],
    [
      'pagamentos',
      p,
      { observacao: 'Atualizada' },
      'observacao'
    ],
    [
      'receitas',
      r,
      { descricao: 'Atualizada' },
      'descricao'
    ],
    [
      'despesas',
      d,
      { descricao: 'Atualizada' },
      'descricao'
    ]
  ]) {
    const listagem = await req(
      'GET',
      `/${resource}?page=1&limit=10`,
      undefined,
      200
    );

    assert(Array.isArray(listagem.data));

    assert.equal(
      typeof listagem.total,
      'number'
    );

    const registro = await consultar(
      resource,
      item.id
    );

    assert.equal(registro.id, item.id);

    const atualizado = await req(
      'PATCH',
      `/${resource}/${item.id}`,
      patch,
      200
    );

    assert.equal(
      atualizado[key],
      patch[key]
    );
  }

  console.log('OK: cinco CRUDs e paginação.');

  // Exclusão lógica da cobrança.

  await excluir('cobrancas', c.id);

  const cobrancaExcluida = await consultar(
    'cobrancas',
    c.id
  );

  assert.equal(cobrancaExcluida.status, 0);

  const boletoPreservado = await consultar(
    'boletos',
    b.id
  );

  assert.equal(boletoPreservado.status, 1);

  const pagamentoPreservado = await consultar(
    'pagamentos',
    p.id
  );

  assert.equal(pagamentoPreservado.status, 1);

  // Exclusão lógica de receitas e despesas.

  for (const [resource, item] of [
    ['receitas', r],
    ['despesas', d]
  ]) {
    await excluir(resource, item.id);

    const registroExcluido = await consultar(
      resource,
      item.id
    );

    assert.equal(registroExcluido.status, 0);
  }

  // Exclusão direta de boletos e pagamentos.

  const c2 = await add('cobrancas', {
    ...charge,
    competencia: '2099-02-01'
  });

  const excluidos = [
    ['cobrancas', c.id],
    ['receitas', r.id],
    ['despesas', d.id]
  ];

  for (const [resource, body] of [
    [
      'boletos',
      { cobrancaId: c2.id }
    ],
    [
      'pagamentos',
      {
        cobrancaId: c2.id,
        valorPago: 10,
        dataPagamento: '2026-10-06T12:00:00Z',
        formaPagamento: 'PIX'
      }
    ]
  ]) {
    const item = await add(resource, body);

    await excluir(resource, item.id);

    const registroExcluido = await consultar(
      resource,
      item.id
    );

    assert.equal(registroExcluido.status, 0);

    excluidos.push([resource, item.id]);
  }

  console.log('OK: exclusão lógica.');

  // Boletos inativos continuam sujeitos à unicidade.

  await req(
    'POST',
    '/boletos',
    { cobrancaId: c2.id },
    409
  );

  console.log('OK: duplicidade de boleto inativo bloqueada.');

  // Cobrança inexistente.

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

  console.log('OK: cobrança inexistente bloqueada.');

  // E.30 - Atualização automática de vencimentos.

  const agora = new Date();

  const partes = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(agora);

  const ano = Number(
    partes.find(p => p.type === 'year').value
  );

  const mes = Number(
    partes.find(p => p.type === 'month').value
  );

  const dia = Number(
    partes.find(p => p.type === 'day').value
  );

  const hoje = new Date(
    Date.UTC(ano, mes - 1, dia)
  );

  const ontem = new Date(
    hoje.getTime() - 86400000
  );

  const amanha = new Date(
    hoje.getTime() + 86400000
  );

  const dataHoje = hoje.toISOString().slice(0, 10);
  const dataOntem = ontem.toISOString().slice(0, 10);
  const dataAmanha = amanha.toISOString().slice(0, 10);

  // Cobrança atrasada.

  const atrasada = await add('cobrancas', {
    imovelId,
    competencia: '2020-01-01',
    valor: 500,
    vencimento: dataOntem
  });

  assert.equal(atrasada.situacao, 'VENCIDO');

  console.log('OK: POST retorna cobrança vencida imediatamente.');

  const listaVencidas = await req(
    'GET',
    `/cobrancas?imovelId=${imovelId}&status=1&situacao=VENCIDO&limit=500`,
    undefined,
    200
  );

  assert(
    listaVencidas.data.some(
      registro => registro.id === atrasada.id
    )
  );

  const atrasadaConsultada = await consultar(
    'cobrancas',
    atrasada.id
  );

  assert.equal(
    atrasadaConsultada.situacao,
    'VENCIDO'
  );

  console.log('OK: vencimento automático.');

  // Cobrança que vence hoje.

  const venceHoje = await add('cobrancas', {
    imovelId,
    competencia: '2020-02-01',
    valor: 500,
    vencimento: dataHoje
  });

  const hojeConsultada = await consultar(
    'cobrancas',
    venceHoje.id
  );

  assert.equal(
    hojeConsultada.situacao,
    'PENDENTE'
  );

  console.log('OK: cobrança que vence hoje permanece pendente.');

  // Prorrogação de cobrança vencida.

  const prorrogadaImediata = await req(
    'PATCH',
    '/cobrancas/' + atrasada.id,
    { vencimento: dataAmanha },
    200
  );

  assert.equal(
    prorrogadaImediata.situacao,
    'PENDENTE'
  );

  console.log('OK: PATCH retorna cobrança pendente imediatamente.');

  const prorrogada = await consultar(
    'cobrancas',
    atrasada.id
  );

  assert.equal(
    prorrogada.situacao,
    'PENDENTE'
  );

  console.log('OK: cobrança prorrogada retorna para pendente.');

  // Cobrança paga.

  const paga = await add('cobrancas', {
    imovelId,
    competencia: '2020-03-01',
    valor: 500,
    vencimento: dataOntem
  });

  await add('pagamentos', {
    cobrancaId: paga.id,
    valorPago: 500,
    dataPagamento: agora.toISOString(),
    formaPagamento: 'PIX'
  });

  const pagaConsultada = await consultar(
    'cobrancas',
    paga.id
  );

  assert.equal(
    pagaConsultada.situacao,
    'PAGO'
  );

  console.log('OK: cobrança paga permanece paga.');

  // Cobrança cancelada.

  const cancelada = await add('cobrancas', {
    imovelId,
    competencia: '2020-04-01',
    valor: 500,
    vencimento: dataOntem
  });

  await req(
    'PATCH',
    '/cobrancas/' + cancelada.id,
    { situacao: 'CANCELADO' },
    200
  );

  const canceladaConsultada = await consultar(
    'cobrancas',
    cancelada.id
  );

  assert.equal(
    canceladaConsultada.situacao,
    'CANCELADO'
  );

  console.log('OK: cobrança cancelada permanece cancelada.');

  // Cobrança inativa.

  const inativa = await add('cobrancas', {
    imovelId,
    competencia: '2020-05-01',
    valor: 500,
    vencimento: dataAmanha
  });

  await excluir('cobrancas', inativa.id);

  await req(
    'PATCH',
    '/cobrancas/' + inativa.id,
    { vencimento: dataOntem },
    200
  );

  const inativaConsultada = await consultar(
    'cobrancas',
    inativa.id
  );

  assert.equal(inativaConsultada.status, 0);

  assert.equal(
    inativaConsultada.situacao,
    'PENDENTE'
  );

  console.log('OK: cobrança inativa preservada.');

  // E.31 - Pagamentos em cobranças canceladas.

  await req(
    'POST',
    '/pagamentos',
    {
      cobrancaId: cancelada.id,
      valorPago: 100,
      dataPagamento: agora.toISOString(),
      formaPagamento: 'PIX',
      status: 1
    },
    400
  );

  console.log('OK: pagamento em cobrança cancelada bloqueado.');

  // E.32 - Limite de pagamentos.

  const cobrancaLimite = await add('cobrancas', {
    imovelId,
    competencia: '2020-06-01',
    valor: 500,
    vencimento: dataAmanha
  });

  const dadosPagamento = {
    cobrancaId: cobrancaLimite.id,
    dataPagamento: agora.toISOString(),
    formaPagamento: 'PIX',
    status: 1
  };

  await req(
    'POST',
    '/pagamentos',
    {
      ...dadosPagamento,
      valorPago: 501
    },
    400
  );

  const parcial = await add('pagamentos', {
    ...dadosPagamento,
    valorPago: 300
  });

  await req(
    'POST',
    '/pagamentos',
    {
      ...dadosPagamento,
      valorPago: 201
    },
    400
  );

  await req(
    'PATCH',
    '/pagamentos/' + parcial.id,
    { valorPago: 501 },
    400
  );

  await req(
    'PATCH',
    '/pagamentos/' + parcial.id,
    { cobrancaId: cancelada.id },
    400
  );

  const restante = await add('pagamentos', {
    ...dadosPagamento,
    valorPago: 200
  });

  const quitada = await consultar(
    'cobrancas',
    cobrancaLimite.id
  );

  assert.equal(quitada.situacao, 'PAGO');

  await req(
    'POST',
    '/pagamentos',
    {
      ...dadosPagamento,
      valorPago: 0.01
    },
    400
  );

  await req(
    'PATCH',
    '/pagamentos/' + parcial.id,
    { valorPago: 301 },
    400
  );

  const parcialPreservado = await consultar(
    'pagamentos',
    parcial.id
  );

  assert.equal(
    Number(parcialPreservado.valorPago),
    300
  );

  // Impedir edição de pagamento após cancelamento.

  await req(
    'PATCH',
    '/cobrancas/' + cobrancaLimite.id,
    { situacao: 'CANCELADO' },
    200
  );

  await req(
    'PATCH',
    '/pagamentos/' + restante.id,
    { valorPago: 100 },
    400
  );

  console.log('OK: limite de pagamentos respeitado.');

  // Precisão de valores monetários.

  const cobrancaDecimal = await add('cobrancas', {
    imovelId,
    competencia: '2020-08-01',
    valor: 0.30,
    vencimento: dataAmanha
  });

  await add('pagamentos', {
    cobrancaId: cobrancaDecimal.id,
    valorPago: 0.10,
    dataPagamento: agora.toISOString(),
    formaPagamento: 'PIX'
  });

  await add('pagamentos', {
    cobrancaId: cobrancaDecimal.id,
    valorPago: 0.20,
    dataPagamento: agora.toISOString(),
    formaPagamento: 'PIX'
  });

  const decimalQuitada = await consultar(
    'cobrancas',
    cobrancaDecimal.id
  );

  assert.equal(decimalQuitada.situacao, 'PAGO');

  console.log('OK: precisão monetária.');

  // E.34 - Registros ativos por padrão.

  for (const resource of recursos) {
    const ativos = await req(
      'GET',
      `/${resource}?limit=500`,
      undefined,
      200
    );

    assert(
      ativos.data.every(
        registro => registro.status === 1
      )
    );

    const inativos = await req(
      'GET',
      `/${resource}?status=0&limit=500`,
      undefined,
      200
    );

    assert(
      inativos.data.every(
        registro => registro.status === 0
      )
    );

    const registroExcluido = excluidos.find(
      ([nome]) => nome === resource
    );

    assert(registroExcluido);

    assert(
      !ativos.data.some(
        registro => registro.id === registroExcluido[1]
      )
    );

    assert(
      inativos.data.some(
        registro => registro.id === registroExcluido[1]
      )
    );
  }

  console.log('OK: listagens filtram registros ativos.');

  // Status ativo por padrão na criação.

  const novaCobranca = await req(
    'POST',
    '/cobrancas',
    {
      imovelId,
      competencia: '2020-09-01',
      valor: 500,
      vencimento: dataAmanha
    },
    201
  );

  created.push(['cobrancas', novaCobranca.id]);

  assert.equal(novaCobranca.status, 1);

  for (const [resource, body] of [
    [
      'boletos',
      { cobrancaId: novaCobranca.id }
    ],
    [
      'pagamentos',
      {
        cobrancaId: novaCobranca.id,
        valorPago: 100,
        dataPagamento: agora.toISOString(),
        formaPagamento: 'PIX'
      }
    ],
    [
      'receitas',
      {
        descricao: 'Teste status padrão',
        valor: 100,
        data: dataHoje
      }
    ],
    [
      'despesas',
      {
        descricao: 'Teste status padrão',
        valor: 50,
        data: dataHoje
      }
    ]
  ]) {
    const registro = await req(
      'POST',
      '/' + resource,
      body,
      201
    );

    created.push([resource, registro.id]);

    assert.equal(registro.status, 1);
  }

  console.log('OK: criação ativa por padrão.');

  // Pagamentos simultâneos.

  const concorrente = await add('cobrancas', {
    imovelId,
    competencia: '2020-07-01',
    valor: 500,
    vencimento: dataAmanha
  });

  const resultados = await Promise.allSettled(
    [1, 2].map(async () => {
      const resposta = await fetch(
        base + '/pagamentos',
        {
          method: 'POST',
          redirect: 'error',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`
          },
          body: JSON.stringify({
            cobrancaId: concorrente.id,
            valorPago: 300,
            dataPagamento: agora.toISOString(),
            formaPagamento: 'PIX',
            status: 1
          })
        }
      );

      const body = await resposta.json();

      if (resposta.status === 201) {
        created.push(['pagamentos', body.id]);
      }

      return resposta.status;
    })
  );

  for (const resultado of resultados) {
    if (resultado.status === 'rejected') {
      throw resultado.reason;
    }
  }

  const statusConcorrentes = resultados.map(
    resultado => resultado.value
  );

  assert.equal(
    statusConcorrentes.filter(
      status => status === 201
    ).length,
    1
  );

  assert.equal(
    statusConcorrentes.filter(
      status => status === 400 || status === 409
    ).length,
    1
  );

  const pagamentosConcorrentes = await req(
    'GET',
    `/pagamentos?cobrancaId=${concorrente.id}&status=1`,
    undefined,
    200
  );

  assert.equal(
    pagamentosConcorrentes.total,
    1
  );

  assert.equal(
    Number(pagamentosConcorrentes.data[0].valorPago),
    300
  );

  const concorrenteConsultada = await consultar(
    'cobrancas',
    concorrente.id
  );

  assert.equal(
    concorrenteConsultada.situacao,
    'PENDENTE'
  );

  console.log('OK: pagamentos simultâneos protegidos.');

  console.log('');
  console.log('========================================');
  console.log('TODOS OS TESTES CRUD FORAM APROVADOS');
  console.log('========================================');
  console.log('OK: autenticação JWT');
  console.log('OK: permissões e escopo');
  console.log('OK: cinco CRUDs');
  console.log('OK: filtros e paginação');
  console.log('OK: exclusão lógica');
  console.log('OK: vencimentos automáticos');
  console.log('OK: pagamentos cancelados');
  console.log('OK: limite de pagamentos');
  console.log('OK: precisão monetária');
  console.log('OK: boletos duplicados');
  console.log('OK: status ativo por padrão');
  console.log('OK: concorrência');
  console.log('========================================');

} finally {
  for (const [resource, id] of created.reverse()) {
    try {
      await excluir(resource, id);
    } catch (error) {
      console.error(
        `Erro na limpeza de ${resource}/${id}:`,
        error.message
      );

      process.exitCode = 1;
    }
  }
}