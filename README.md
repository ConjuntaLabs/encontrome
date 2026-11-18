# encontro.me

Plataforma da comunidade **encontro.me** — mulheres empreendedoras ("uma produtora de encontros").
Landing dinâmica + login de membro + painel admin + superadmin.

Stack: **Node 22 + `node:sqlite`** (sem dependências), SSR no `server.js`. Conteúdo todo no banco e editável pelos painéis.

## Rodar local

Precisa do **Node 22+** (o `node:sqlite` só existe a partir do 22.5). Com nvm:

```bash
nvm use 22
npm run seed        # cria data/encontrome.sqlite com o conteúdo inicial
npm start           # http://localhost:4600
```

`npm run seed -- --reset` apaga o conteúdo e recria. `npm run dev` roda com `--watch`.

## Papéis

| Papel | Acessa |
|---|---|
| **superadmin** (dono) | `/superadmin` — textos do site, seções, números de impacto, contas da equipe, visitas |
| **admin** (gestora) | `/admin` — CRUD de todo conteúdo + moderação + aprovação de membros + leads |
| **membro** (empreendedora) | `/painel` — perfil, feed, escambo, divulgação, mural |

**Contas em desenvolvimento:** fora de produção (`NODE_ENV` ≠ `production`), o `seed.js` cria contas demo com senhas locais (dono `super-local`, admin `admin-local`, membros `membro-local`) só para testar. Em **produção essas contas ficam desativadas**: o dono é criado a partir de `SUPERADMIN_EMAIL` + `SUPERADMIN_SENHA` (variáveis de ambiente), e os demais entram pelo cadastro + aprovação do admin. Para forçar as contas demo mesmo em produção, use `SEED_DEMO=1`.

## Fluxo da comunidade

1. A empreendedora se cadastra em `/cadastro` → entra como **pendente** (perfil ainda não público).
2. O admin aprova em `/admin` → **ativa**, o perfil entra no diretório (`/participantes/:slug`) e ela pode publicar.
3. Feed, mural, escambo e divulgação das membros passam por moderação do admin.
4. O **Mapa das Conexões** da home é alimentado pela tabela `conexoes` (quem comprou/indicou/fez parceria com quem).

## Estrutura

- `server.js` — HTTP, rotas, SSR, estáticos, uploads, visitas, auth e API (`/api/public|auth|conta|membro|admin|super`).
- `render.js` — HTML das páginas públicas (home, lugar, participante, blog, 404).
- `db.js` — schema `node:sqlite` + helpers de consulta + config key/value.
- `lib.js` — helpers puros (slug, escape, scrypt, token HMAC, markdown).
- `seed.js` — conteúdo inicial (idêntico à landing original).
- `public/` — `css/` (style.css da landing + panel.css), `js/` (site.js + app.js + admin.js + superadmin.js), páginas de app (`entrar/cadastro/painel/admin/superadmin.html`).
- `data/` — banco `encontrome.sqlite` + `uploads/` (fora do git).

## Variáveis de ambiente

| Var | Uso |
|---|---|
| `PORT` | porta (padrão 4600) |
| `DB_PATH` | caminho do banco (uploads ficam em `dirname(DB_PATH)/uploads`) |
| `CANONICAL_HOST` | domínio canônico (ex.: `encontro.me`). Sem ele o site fica `noindex` (local/preview) |
| `SUPERADMIN_EMAIL` / `SUPERADMIN_SENHA` | garante o dono no boot |
| `SEGREDO` | segredo dos tokens (gera um em `data/.segredo` se faltar) |

## Deploy (Docker → Dokploy)

`push` na `main` do repositório **ConjuntaLabs/encontrome** dispara o `.github/workflows/deploy.yml`: build da imagem (`Dockerfile`, Node 22 Alpine, sem deps), push no registry da Magalu Cloud (`:latest` + `:sha-<commit>`) e deploy no Dokploy. O container roda `node seed.js && node server.js` (o seed é idempotente: só preenche o que falta).

No app do Dokploy, configure:

- **Volume** montado em **`/data`** (banco + uploads sobrevivem ao deploy). O container já usa `DATA_DIR=/data`.
- **Porta** `3000` (o `Dockerfile` expõe e o server lê `PORT`).
- **Variáveis de ambiente:**
  - `SUPERADMIN_EMAIL` + `SUPERADMIN_SENHA` — **obrigatórias** (sem elas nenhum dono é criado e não há como logar).
  - `CANONICAL_HOST=encontro.me` — domínio canônico; sem ele o site fica `noindex`.
  - `SEGREDO` — segredo dos tokens (recomendado fixar; senão é gerado em `/data/.segredo`).

Cloudflare na frente, como nos outros sites.

### Secrets do CI (repo → Settings → Secrets and variables → Actions)

`MGC_REGISTRY_USERNAME`, `MGC_REGISTRY_PASSWORD`, `DOKPLOY_URL`, `DOKPLOY_APP_ID`, `DOKPLOY_API_KEY`. Sem os `DOKPLOY_*` a imagem é publicada e o deploy é pulado.
