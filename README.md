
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

O Prisma 6 foi fixado deliberadamente para manter a compatibilidade
com a configuração DATABASE_URL presente no schema.

## Funcionalidades

- CRUD de cobranças, boletos, pagamentos, receitas e despesas.
- Autenticação JWT.
- Autorização por perfil SINDICO e MORADOR.
- Restrição de acesso do morador aos imóveis autorizados.
- Exclusão lógica dos registros.
- Recálculo automático da situação das cobranças.
- Prevenção de cobranças duplicadas.
- Paginação, filtros e busca.
- Validação de dados com DTOs.
- Tratamento padronizado de erros.
- Swagger configurável por variável de ambiente.
- Healthcheck da aplicação e do banco de dados.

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
| DATABASE_URL | URL de conexão com o MySQL. |
| DATABASE_URL_DOCKER | URL do MySQL utilizado pelo Docker local. |
| JWT_SECRET | Chave utilizada na validação dos tokens JWT. |
| API_PREFIX | Prefixo das rotas da API. |
| PORT | Porta de execução da aplicação. |
| SWAGGER_ENABLED | Habilita ou desabilita o Swagger. |

Configuração não sensível do ambiente local:

API_PREFIX=condominio/financeiro
PORT=7523
SWAGGER_ENABLED=false

As credenciais devem ser configuradas no ambiente correspondente.

O arquivo .env não deve ser enviado ao GitHub.

No servidor, DATABASE_URL, JWT_SECRET e PORT devem ser
fornecidos pelo Infisical.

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

Em uma instalação nova, prepare previamente as tabelas do
banco de dados utilizando o schema do Prisma.

Para inicializar um banco exclusivamente de desenvolvimento:

```bash
npm ci
npx prisma generate
npx prisma db push
```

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

Considerando API_PREFIX=condominio/financeiro:

| Recurso | Rota |
| --- | --- |
| Cobranças | /condominio/financeiro/cobrancas |
| Boletos | /condominio/financeiro/boletos |
| Pagamentos | /condominio/financeiro/pagamentos |
| Receitas | /condominio/financeiro/receitas |
| Despesas | /condominio/financeiro/despesas |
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

## Paginação e filtros

Exemplo de paginação:

```http
GET /condominio/financeiro/cobrancas?page=1&limit=20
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

Exemplo:

```http
GET /condominio/financeiro/cobrancas?imovelId=1&status=1
```

Para moradores, o escopo de imóveis é determinado
exclusivamente pelo JWT.

## Exemplo de cadastro de cobrança

POST /condominio/financeiro/cobrancas

```json
{
  "imovelId": 1,
  "descricao": "Taxa condominial",
  "competencia": "2026-10-01",
  "valor": 500,
  "vencimento": "2026-10-10",
  "situacao": "PENDENTE",
  "status": 1
}
```

Utilize os IDs retornados pela API nas operações seguintes.

## Regras de negócio

### Exclusão lógica

A operação DELETE altera o status do registro para 0,
em vez de removê-lo fisicamente do banco de dados.

Uma exclusão bem-sucedida retorna HTTP 204.

Os registros excluídos logicamente permanecem armazenados.
Utilize status=1 nas listagens para consultar registros ativos.

A exclusão lógica de uma cobrança não remove fisicamente
os boletos e pagamentos relacionados.

### Situação da cobrança

Ao cadastrar, alterar ou excluir um pagamento,
a situação da cobrança é recalculada dentro de uma transação.

- PAGO: pagamentos ativos atingem o valor da cobrança.
- PENDENTE: valor ainda não atingido e cobrança não vencida.
- VENCIDO: valor ainda não atingido e vencimento ultrapassado.
- CANCELADO: situação preservada durante o recálculo.

### Cobranças duplicadas

Não é permitido cadastrar duas cobranças para o mesmo
imóvel e a mesma data de competência.

Uma tentativa de cadastro duplicado retorna HTTP 409.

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
| 400 | Dados inválidos ou restrição de relacionamento. |
| 401 | Token ausente, inválido ou expirado. |
| 403 | Acesso não permitido para o perfil. |
| 404 | Registro ou rota não encontrada. |
| 409 | Conflito ou registro duplicado. |
| 500 | Erro interno. |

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

O deploy é configurado pelo Jenkinsfile principal.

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

O arquivo .infisical.yaml contém a identificação
do projeto no Infisical.

Antes do deploy, o responsável pela infraestrutura
deve confirmar:

- Projeto e ambiente corretos no Infisical.
- Existência das variáveis obrigatórias.
- Compatibilidade do JWT_SECRET entre os serviços.
- Permissões da credencial utilizada pelo Jenkins.
- Compatibilidade da CLI do Infisical.
- Prefixo e porta esperados pelo gateway.

A integração definitiva com o ambiente do servidor
ainda depende da validação dessas configurações.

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
├── .env.example
├── .gitignore
├── .infisical.yaml
├── docker-compose.yml
├── docker-compose.local.yml
├── docker-compose.test.yml
├── Dockerfile
├── Jenkinsfile
├── package.json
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

Os testes unitários e E2E utilizam mocks para simular
as operações do banco de dados.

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

#### 4. Verificar a conexão com o banco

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

#### 5. Configurar as variáveis temporárias

```cmd
set "API_URL=http://127.0.0.1:7524/condominio/financeiro"
set "JWT_SECRET=financeiro_jwt_apenas_testes"
set "ALLOW_LOCAL_CRUD_TEST=true"
```

Essas variáveis são exclusivas da sessão atual do terminal.

#### 6. Executar os testes CRUD

```cmd
npm run test:crud
echo %ERRORLEVEL%
```

O código de saída esperado é 0.

O script verifica:

- CRUD de cobranças, boletos, pagamentos, receitas e despesas.
- Autenticação JWT obrigatória.
- Permissões do síndico e do morador.
- Restrição de acesso aos imóveis autorizados.
- Paginação e filtros.
- Exclusão lógica.
- Recálculo da situação das cobranças.
- Validação dos dados.
- Conflitos de registros duplicados.
- Restrições de chaves estrangeiras.
- Desativação dos registros criados durante os testes.

#### 7. Encerrar o ambiente de testes

```cmd
docker compose -p financeiro-test -f docker-compose.test.yml down
```

O comando preserva o volume do banco de testes.

#### 8. Limpar as variáveis temporárias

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
- Os registros excluídos logicamente permanecem no banco
  de testes com status 0.
- O script exige autorização explícita para execução local.

### Resultados da validação

Validação realizada em 06/12/2026:

| Categoria | Resultado |
| --- | --- |
| Testes unitários executados | 90/90 aprovados |
| Testes E2E | 35/35 aprovados |
| Script CRUD com MySQL | Aprovado |
| Código de saída do script CRUD | 0 |
| Falhas registradas | 0 |



## Limites do projeto

- Não realiza emissão bancária real de boletos.
- Não realiza processamento real de PIX.
- Não possui integração direta com instituições financeiras.
- Não gera automaticamente documentos bancários.
- O recálculo da cobrança ocorre nas operações de pagamento.
- A integração com os demais módulos depende da
  configuração do ambiente e do gateway.

## Referências técnicas

- https://docs.nestjs.com/
- https://docs.nestjs.com/recipes/prisma
- https://www.prisma.io/docs/
- https://docs.docker.com/
- https://infisical.com/docs/
- https://www.jenkins.io/doc/
