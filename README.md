# Projeto Integrador V — Backend Financeiro

Backend acadêmico do módulo Financeiro de Gestão de Condomínio.

## Tecnologias

- Node.js
- NestJS 11
- TypeScript
- Prisma 6.19
- MySQL 8
- Docker e Docker Compose
- JWT (HS256)
- Infisical
- Jenkins
- Vitest
- Supertest

O Prisma 6 foi fixado deliberadamente para manter a compatibilidade
com a configuração DATABASE_URL presente no schema.

## Funcionalidades

- CRUD de cobranças, boletos, pagamentos, receitas e despesas.
- Autenticação JWT.
- Integração com o campo usuarioPerfil do módulo Moradores.
- Autorização por perfil SINDICO e MORADOR.
- Restrição de acesso do morador aos imóveis autorizados.
- Exclusão lógica dos registros.
- Listagem de registros ativos por padrão.
- Criação de registros ativos por padrão.
- Atualização automática de cobranças vencidas.
- Recálculo automático da situação das cobranças.
- Bloqueio de pagamentos em cobranças canceladas.
- Bloqueio de pagamentos acima do valor devido.
- Proteção transacional contra pagamentos simultâneos.
- Precisão decimal nos cálculos monetários.
- Prevenção de cobranças e boletos duplicados.
- Paginação, filtros e busca.
- Validação de dados com DTOs.
- Tratamento padronizado de erros.
- Proteção de informações sensíveis nos logs de produção.
- Swagger configurável por variável de ambiente.
- Healthcheck da aplicação e do banco de dados.
- Testes unitários, E2E e integração com MySQL.

## Requisitos

- Node.js 22 LTS ou compatível.
- npm.
- Docker Desktop com Docker Compose.
- MySQL 8, caso não seja utilizado o banco local do Docker.
- Git.

## Variáveis de ambiente

Crie um arquivo .env utilizando o .env.example como referência.

| Variável | Descrição |
| --- | --- |
| DATABASE_URL | URL de conexão com o banco Financeiro. No servidor compartilhado da faculdade, acrescente `?connection_limit=5` ao final para limitar as conexões abertas. |
| DATABASE_URL_DOCKER | URL do MySQL utilizado pelo Docker local. |
| JWT_SECRET | Chave utilizada na validação dos tokens JWT. |
| API_PREFIX | Prefixo das rotas da API. Deixe vazio (padrão), como no MS Moradores. |
| PORT | Porta de execução da aplicação. |
| SWAGGER_ENABLED | Habilita ou desabilita o Swagger. |

Configuração não sensível:

```env
API_PREFIX=
PORT=7523
SWAGGER_ENABLED=false
```

As credenciais devem ser configuradas no ambiente correspondente.

O arquivo .env não deve ser enviado ao GitHub.

No servidor, DATABASE_URL, JWT_SECRET e PORT
devem ser fornecidos pelo Infisical. O API_PREFIX fica vazio ou ausente.

O JWT_SECRET deve ser compatível com o utilizado pelo
módulo Moradores e pelo gateway.

A DATABASE_URL deve apontar para o banco de dados
específico do módulo Financeiro.

## Executar localmente com Docker

1. Clone o repositório.
2. Abra um terminal na pasta financeiro-api.
3. Copie o arquivo .env.example para .env.

No Windows CMD:

```cmd
copy .env.example .env
```

4. Preencha as variáveis de ambiente com os valores locais.

A variável DATABASE_URL_DOCKER deve utilizar o hostname mysql
e a porta interna 3306.

Para execução diretamente no Windows, utilize DATABASE_URL
com o endereço e a porta acessível pelo host.

5. Inicie os containers:

```bash
docker compose -f docker-compose.yml -f docker-compose.local.yml --profile local up -d --build
```

6. Verifique os containers:

```bash
docker compose -f docker-compose.yml -f docker-compose.local.yml --profile local ps
```

7. Verifique a saúde da API:

```bash
curl http://localhost:7523/health
```

Em uma instalação nova, prepare as tabelas do banco
de dados utilizando o schema do Prisma.

Para inicializar um banco exclusivamente de desenvolvimento:

```bash
npm ci
npx prisma generate
npx prisma db push
```

Caso necessário, inicie primeiro o container MySQL
e aguarde sua inicialização antes de preparar as tabelas.

Não execute prisma db push em produção sem autorização
e planejamento da alteração do banco.

## Executar sem Docker

Configure um servidor MySQL e preencha o DATABASE_URL no .env.

Execute:

```bash
npm ci
npm run setup
npm start
```

O comando setup prepara o Prisma Client, o banco de dados
e a compilação do projeto.

Utilize esse procedimento de preparação somente em um
banco de desenvolvimento.

## Endpoints

Com API_PREFIX vazio (padrão; o gateway acrescenta o prefixo `/financeiro` por fora):

| Recurso | Rota |
| --- | --- |
| Cobranças | /cobrancas |
| Boletos | /boletos |
| Pagamentos | /pagamentos |
| Receitas | /receitas |
| Despesas | /despesas |
| Healthcheck | /health |

Os recursos financeiros possuem as seguintes operações:

| Método | Operação |
| --- | --- |
| POST | Cadastrar registro. |
| GET | Listar registros. |
| GET /:id | Consultar registro por ID. |
| PATCH /:id | Alterar registro parcialmente. |
| DELETE /:id | Realizar exclusão lógica. |

A rota /health não utiliza o prefixo da API e não exige
autenticação.

## Autenticação e autorização

As rotas financeiras exigem um token JWT válido,
enviado no cabeçalho HTTP:

```http
Authorization: Bearer SEU_TOKEN
```

O algoritmo utilizado é HS256.

O JWT_SECRET deve ser compatível com o utilizado pelo
serviço responsável pela emissão dos tokens.

### Estrutura do JWT

Exemplo de payload para um morador:

```json
{
  "usuarioPerfil": "MORADOR",
  "usuarioId": 20,
  "moradorId": 30,
  "imovelIds": [1, 2]
}
```

O campo usuarioPerfil é utilizado como referência
principal para autorização.

O campo role permanece aceito como alternativa
para compatibilidade com tokens anteriores.

Caso usuarioPerfil e role sejam informados com valores
diferentes, o token será rejeitado.

O token deve possuir uma assinatura válida e
um prazo de expiração válido.

Os campos usuarioId e moradorId representam as
referências de identificação do usuário.

### Perfil SINDICO

Possui acesso às operações financeiras de leitura,
cadastro, alteração e exclusão.

### Perfil MORADOR

Possui acesso somente às operações GET de:

- Cobranças.
- Boletos.
- Pagamentos.

O acesso é limitado aos imóveis presentes no campo
imovelIds do JWT.

O morador não possui acesso às receitas, despesas
ou operações de escrita.

Os imóveis autorizados são determinados pelo token,
e não pelos parâmetros enviados pelo cliente.

Um morador sem imóveis autorizados recebe uma
listagem vazia.

A consulta de um registro fora do escopo autorizado
retorna HTTP 404.

## Paginação e filtros

Exemplo de paginação:

```http
GET /cobrancas?page=1&limit=20
```

O limite máximo por página é 500 registros.

Também é aceito o parâmetro pageSize.

| Recurso | Filtros |
| --- | --- |
| Cobranças | status, situacao, imovelId, busca |
| Boletos | status, imovelId, cobrancaId, busca |
| Pagamentos | status, formaPagamento, imovelId, cobrancaId, busca |
| Receitas | status, categoria, busca |
| Despesas | status, categoria, busca |

Exemplo de resposta paginada:

```json
{
  "data": [],
  "total": 0
}
```

Por padrão, as listagens retornam somente
registros ativos com status igual a 1.

Para consultar registros ativos:

```http
GET /cobrancas?status=1
```

Para consultar registros inativos:

```http
GET /cobrancas?status=0
```

Para consultar cobranças vencidas:

```http
GET /cobrancas?situacao=VENCIDO
```

Para moradores, o escopo de imóveis é determinado
exclusivamente pelo JWT.

## Exemplo de cadastro de cobrança

POST /cobrancas

```json
{
  "imovelId": 1,
  "descricao": "Taxa condominial",
  "competencia": "2026-12-01",
  "valor": 500,
  "vencimento": "2026-12-10",
  "situacao": "PENDENTE",
  "status": 1
}
```

Utilize os IDs retornados pela API nas operações seguintes.

## Exemplo de cadastro de pagamento

POST /pagamentos

```json
{
  "cobrancaId": 1,
  "valorPago": 200,
  "dataPagamento": "2026-12-07T12:00:00Z",
  "formaPagamento": "PIX",
  "observacao": "Pagamento parcial",
  "status": 1
}
```

Formas de pagamento disponíveis:

- PIX
- BOLETO
- CARTAO
- TRANSFERENCIA
- DINHEIRO
- OUTRO

## Regras de negócio

### Status dos registros

Os cinco recursos financeiros utilizam status para
controlar a situação de atividade dos registros.

- status 1: registro ativo.
- status 0: registro inativo.

Quando o status não é informado no cadastro,
o registro é criado como ativo.

Quando o status não é informado na listagem,
somente registros ativos são retornados.

Registros antigos com status nulo não são considerados
ativos pelo filtro padrão.

### Exclusão lógica

A operação DELETE altera o status do registro para 0,
em vez de removê-lo fisicamente do banco de dados.

Uma exclusão bem-sucedida retorna HTTP 204.

Os registros excluídos logicamente permanecem armazenados.

Utilize status=0 nas listagens para consultar registros
inativos.

A consulta individual por ID continua disponível
conforme as permissões do usuário.

A exclusão lógica de uma cobrança também desativa
(status = 0) o boleto e os pagamentos dela, que deixam de
aparecer nas listagens e nos totais.

O par imóvel + competência é único no banco. Ao cadastrar uma
cobrança para um par cujo registro foi excluído, a cobrança
excluída é reativada com os novos dados, sem o boleto e os
pagamentos antigos. Se o registro estiver ativo, a API responde 409.

O mesmo vale para o boleto: cada cobrança tem no máximo um. Um
boleto excluído é reativado ao cadastrar outro para a mesma
cobrança, e um boleto ativo gera 409.

### Situação da cobrança

As cobranças possuem quatro situações:

- PAGO: pagamentos ativos atingem o valor da cobrança.
- PENDENTE: valor ainda não atingido e cobrança não vencida.
- VENCIDO: valor ainda não atingido e vencimento ultrapassado.
- CANCELADO: situação preservada durante o recálculo.

Ao cadastrar, alterar ou excluir um pagamento,
a situação da cobrança é recalculada dentro de uma transação.

Somente pagamentos ativos são considerados no cálculo.

### Atualização automática de vencimentos

A situação das cobranças ativas é atualizada
durante as operações de cadastro, alteração e consulta
de cobranças.

Uma cobrança pendente com vencimento anterior
à data atual passa para VENCIDO.

Uma cobrança vencida que recebe uma nova data
de vencimento válida pode retornar para PENDENTE.

Uma cobrança que vence no dia atual permanece
pendente até o próximo dia.

O cálculo utiliza o horário de Brasília,
America/Sao_Paulo.

Cobranças pagas, canceladas e inativas são preservadas
pela atualização automática de vencimentos.

### Validação de pagamentos

Não é permitido cadastrar pagamentos vinculados
a cobranças inexistentes ou canceladas.

Também não é permitido alterar um pagamento de forma
que permaneça vinculado a uma cobrança cancelada.

A transferência de um pagamento para uma cobrança
cancelada é bloqueada.

A exclusão lógica de pagamentos continua disponível,
inclusive quando a cobrança está cancelada.

### Limite de pagamentos

O total dos pagamentos ativos não pode ultrapassar
o valor devido da cobrança nas operações de pagamento.

Exemplo:

- Valor da cobrança: R$ 500,00.
- Total já pago: R$ 300,00.
- Saldo disponível: R$ 200,00.

Um novo pagamento ativo de R$ 200,00 é permitido.

Um novo pagamento ativo de R$ 201,00 é rejeitado
com HTTP 400.

A validação também é aplicada durante alterações
e transferências de pagamentos.

Na alteração de um pagamento, seu valor anterior
não deve ser contabilizado duas vezes.

Os cálculos monetários utilizam Prisma.Decimal
para evitar imprecisões de ponto flutuante.

### Pagamentos simultâneos

As operações de pagamento utilizam transações
para proteger a consistência dos valores.

A validação com MySQL verificou que duas requisições
simultâneas de R$ 300,00 para uma cobrança de R$ 500,00
não são aprovadas em conjunto.

Conflitos transacionais podem retornar HTTP 409.

### Cobranças duplicadas

Não é permitido cadastrar duas cobranças para o mesmo
imóvel e a mesma data de competência.

Uma tentativa de cadastro duplicado retorna HTTP 409.

### Boletos duplicados

Cada cobrança pode possuir somente um boleto.

Uma tentativa de cadastrar outro boleto para a mesma
cobrança retorna HTTP 409.

A restrição também permanece válida quando o boleto
existente está inativo.

O cadastro não utiliza mais upsert silencioso.

### Relacionamentos

- Uma cobrança pode possuir um boleto.
- Uma cobrança pode possuir vários pagamentos.
- As cobranças retornam a relação com o boleto.
- Boletos e pagamentos retornam a cobrança relacionada.
- O imovelId representa uma referência externa.

## Respostas HTTP

| Código | Significado |
| --- | --- |
| 200 | Operação realizada com sucesso. |
| 201 | Registro criado. |
| 204 | Exclusão lógica realizada. |
| 400 | Dados inválidos ou violação de regra de negócio. |
| 401 | Token ausente, inválido ou expirado. |
| 403 | Acesso não permitido para o perfil. |
| 404 | Registro ou rota não encontrada. |
| 409 | Conflito ou registro duplicado. |
| 500 | Erro interno. |

## Tratamento de erros

Os erros conhecidos do Prisma são tratados
por um filtro de exceções.

As respostas de erro seguem uma estrutura padronizada:

```json
{
  "statusCode": 409,
  "message": "Já existe um registro com estes campos únicos."
}
```

Em produção, os logs do filtro registram o código
do erro do Prisma, evitando a exposição de mensagens
detalhadas do banco de dados.

## Swagger

O Swagger é controlado pela variável SWAGGER_ENABLED.

Para habilitar no ambiente local:

```env
SWAGGER_ENABLED=true
```

Reinicie a aplicação ou recrie o container após a alteração.

Endereço local:

http://localhost:7523/docs

As requisições às rotas financeiras continuam exigindo
um JWT válido.

No servidor, mantenha o Swagger desativado.

## CORS

O CORS não é habilitado pela aplicação.

O frontend deve acessar a API pela mesma origem,
por meio do gateway configurado para o sistema.

## Deploy no servidor

O deploy é configurado pelo arquivo JenkinsFile principal.

O pipeline está estruturado para:

1. Realizar checkout do repositório.
2. Exportar as variáveis do Infisical.
3. Criar temporariamente o arquivo .env.
4. Verificar as variáveis obrigatórias.
5. Validar o Docker Compose principal.
6. Construir a imagem Docker.
7. Iniciar o container financeiro-api.
8. Verificar a execução do container.
9. Consultar o endpoint /health.
10. Remover o arquivo .env temporário do workspace.

O Docker Compose principal é utilizado no servidor.

O docker-compose.local.yml é exclusivo para
desenvolvimento local.

O docker-compose.test.yml é exclusivo para
testes automatizados de integração.

O arquivo .infisical.yaml contém a identificação
do projeto no Infisical.

### Configuração do Infisical

Variáveis obrigatórias:

- DATABASE_URL
- JWT_SECRET
- PORT

Configuração esperada:

```env
API_PREFIX=
PORT=7523
SWAGGER_ENABLED=false
```

As credenciais devem permanecer armazenadas
no gerenciador de segredos.

### Banco de dados do servidor

O arquivo banco-servidor.sql contém a estrutura
do banco de dados Financeiro.

O nome do banco previsto no projeto é:

```text
20262m_prj5_condominio_financeiro
```

O nome exato deve ser confirmado no servidor,
considerando a diferenciação entre letras
maiúsculas e minúsculas.

A DATABASE_URL deve utilizar o nome efetivamente
configurado no MySQL do servidor.

### Healthcheck no gateway

O endpoint de saúde da aplicação é:

```http
GET /health
```

A porta interna prevista é 7523.

O gateway cadastra o Financeiro com destino http://<IP-INTERNO>:7523
(sem caminho), igual ao MS Moradores, e consulta /health.

### Pendências de infraestrutura

Antes do deploy definitivo, o responsável pela
infraestrutura deve confirmar:

- Projeto, ambiente e caminho corretos no Infisical.
- Existência das variáveis obrigatórias.
- Compatibilidade do JWT_SECRET entre os serviços.
- Contrato real dos tokens emitidos pelo módulo Moradores.
- Credencial correta do projeto no Jenkins.
- Permissões da credencial para acessar o Infisical.
- Compatibilidade da CLI do Infisical.
- Nome exato do banco de dados Financeiro no servidor.
- Prefixo e porta esperados pelo gateway.
- Configuração do healthcheck no gateway.
- Execução do pipeline Jenkins no servidor.

A validação local foi concluída com sucesso.

A integração definitiva com o servidor depende
da confirmação dessas configurações externas.

## Organização do projeto

```text
financeiro-api/
├── prisma/
│   └── schema.prisma
├── scripts/
│   └── test-crud.mjs
├── src/
│   ├── auth/
│   ├── boletos/
│   ├── cobrancas/
│   ├── common/
│   ├── despesas/
│   ├── health/
│   ├── pagamentos/
│   ├── prisma/
│   ├── receitas/
│   ├── app.module.ts
│   └── main.ts
├── test/
│   └── app.e2e-spec.ts
├── .dockerignore
├── .env.example
├── .gitignore
├── .infisical.yaml
├── banco-servidor.sql
├── docker-compose.yml
├── docker-compose.local.yml
├── docker-compose.test.yml
├── Dockerfile
├── JenkinsFile
├── package.json
├── package-lock.json
├── vitest.config.ts
├── vitest.config.e2e.ts
└── README.md
```

## Desenvolvimento

Compilar o projeto:

```bash
npm run build
```

Executar a aplicação:

```bash
npm start
```

Compilação contínua:

```bash
npm run start:dev
```

O comando de compilação contínua não reinicia
automaticamente a aplicação.

Visualizar o banco de desenvolvimento:

```bash
npx prisma studio
```

Parar os containers locais preservando o volume:

```bash
docker compose -f docker-compose.yml -f docker-compose.local.yml --profile local down
```

## Testes

O projeto utiliza Vitest para testes unitários e E2E,
além de um script de integração CRUD com MySQL.

### Testes unitários

```bash
npm ci
npm test
```

### Testes E2E

```bash
npm run test:e2e
```

### Compilação

```bash
npm run build
```

### Validação conjunta

```bash
npm test && npm run test:e2e && npm run build
```

Os testes unitários e E2E utilizam mocks para simular
as operações do banco de dados.

Os testes CRUD utilizam uma instância real do MySQL
em um ambiente Docker isolado.

### Cobertura funcional dos testes

- Autenticação JWT.
- Validação do campo usuarioPerfil.
- Compatibilidade com o campo role.
- Permissões do síndico e do morador.
- Restrição de acesso aos imóveis autorizados.
- CRUD dos cinco recursos financeiros.
- Paginação e filtros.
- Exclusão lógica.
- Atualização automática de vencimentos.
- Recálculo da situação das cobranças.
- Bloqueio de pagamentos em cobranças canceladas.
- Bloqueio de pagamentos acima do valor devido.
- Validação de pagamentos acumulados.
- Precisão monetária.
- Proteção contra pagamentos simultâneos.
- Prevenção de cobranças duplicadas.
- Prevenção de boletos duplicados.
- Criação de registros ativos por padrão.
- Listagem de registros ativos por padrão.
- Validação dos dados.
- Healthcheck.

### Testes CRUD com MySQL

Os testes CRUD devem utilizar exclusivamente o ambiente
isolado definido no docker-compose.test.yml.

O ambiente de testes possui:

- API na porta 7524.
- MySQL na porta 3308.
- Banco de dados financeiro_test.
- Volume e rede Docker independentes.
- Credenciais fictícias exclusivas para testes.

Execute os comandos abaixo no Windows CMD.

#### 1. Iniciar o MySQL de testes

```cmd
docker compose -p financeiro-test -f docker-compose.test.yml up -d mysql-test
```

Aguarde o MySQL apresentar o status healthy.

#### 2. Preparar o banco de testes

```cmd
set "DATABASE_URL=mysql://financeiro_test:financeiro_test_dev@127.0.0.1:3308/financeiro_test"
npx prisma db push
```

Confirme que o Prisma utiliza o banco financeiro_test
na porta 3308.

#### 3. Iniciar a API de testes

```cmd
docker compose -p financeiro-test -f docker-compose.test.yml up -d --build financeiro-api-test
```

#### 4. Verificar os containers

```cmd
docker compose -p financeiro-test -f docker-compose.test.yml ps
```

Os containers da API e do MySQL devem apresentar
o status healthy.

#### 5. Verificar a conexão com o banco

```cmd
docker exec financeiro-api-test node -e "const u = new URL(process.env.DATABASE_URL); console.log(u.hostname, u.port, u.pathname)"
```

Resultado esperado:

```text
mysql-test 3306 /financeiro_test
```

Verifique também a saúde da API:

```cmd
curl -i http://127.0.0.1:7524/health
```

O resultado esperado é HTTP 200.

#### 6. Configurar as variáveis temporárias

```cmd
set "API_URL=http://127.0.0.1:7524"
```

```cmd
for /f "delims=" %i in ('docker exec financeiro-api-test node -p "process.env.JWT_SECRET"') do @set "JWT_SECRET=%i"
```

```cmd
set "ALLOW_LOCAL_CRUD_TEST=true"
```

Essas variáveis são exclusivas da sessão atual do terminal.

#### 7. Executar os testes CRUD

```cmd
npm run test:crud
```

Em seguida:

```cmd
echo %ERRORLEVEL%
```

O código de saída esperado é 0.

O resultado esperado inclui:

```text
TODOS OS TESTES CRUD FORAM APROVADOS

OK: autenticação JWT
OK: permissões e escopo
OK: cinco CRUDs
OK: filtros e paginação
OK: exclusão lógica
OK: vencimentos automáticos
OK: pagamentos cancelados
OK: limite de pagamentos
OK: precisão monetária
OK: boletos duplicados
OK: status ativo por padrão
OK: concorrência
```

#### 8. Encerrar o ambiente de testes

```cmd
docker compose -p financeiro-test -f docker-compose.test.yml down
```

O comando preserva o volume do banco de testes.

#### 9. Limpar as variáveis temporárias

```cmd
set "API_URL="
set "JWT_SECRET="
set "DATABASE_URL="
set "ALLOW_LOCAL_CRUD_TEST="
```

### Segurança dos testes

- Nunca execute testes CRUD em produção.
- Utilize exclusivamente o banco isolado de testes.
- Não utilize credenciais reais no ambiente de testes.
- Não modifique o .env original para executar os testes.
- O script exige autorização explícita para execução local.
- O script exige a utilização da porta de testes 7524.
- Os registros criados são desativados durante a limpeza.
- Os registros excluídos logicamente permanecem no banco
  de testes com status 0.

### Resultados da validação

Validação final realizada em 07/12/2026:

| Categoria | Resultado |
| --- | --- |
| Testes unitários | Aprovados |
| Testes E2E | 61/61 aprovados |
| Build TypeScript | Aprovado |
| Build Docker | Aprovado |
| Container da API | Healthy |
| Container MySQL | Healthy |
| Healthcheck | HTTP 200 |
| Banco isolado | Validado |
| Script CRUD com MySQL | Aprovado |
| Precisão monetária | Aprovada |
| Pagamentos simultâneos | Aprovados |
| Código de saída do script CRUD | 0 |
| Falhas na execução final | 0 |
| Limpeza do ambiente de testes | Concluída |

## Limites do projeto

- Não realiza emissão bancária real de boletos.
- Não realiza processamento real de PIX.
- Não possui integração direta com instituições financeiras.
- Não gera automaticamente documentos bancários.
- A atualização automática de vencimentos ocorre nas
  operações de cobrança, sem uma rotina diária agendada.
- O recálculo dos pagamentos ocorre nas operações
  de cadastro, alteração e exclusão de pagamentos.
- A validação do limite de pagamentos não representa
  uma auditoria retroativa de todos os registros existentes.
- A integração com os demais módulos depende da
  configuração do ambiente e do gateway.
- A execução do pipeline no servidor ainda precisa
  ser validada pela equipe responsável.

## Referências técnicas

- https://docs.nestjs.com/
- https://docs.nestjs.com/recipes/prisma
- https://www.prisma.io/docs/
- https://docs.docker.com/
- https://infisical.com/docs/
- https://www.jenkins.io/doc/
- https://vitest.dev/