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

## Papéis e contas (seed)

| Papel | Acessa | Conta de exemplo |
|---|---|---|
| **superadmin** (dono) | `/superadmin` — textos do site, seções, números de impacto, contas da equipe, visitas | `thiagovernetti@gmail.com` / `super-local` |
| **admin** (gestora) | `/admin` — CRUD de todo conteúdo + moderação + aprovação de membros + leads | `admin@encontro.me` / `admin-local` |
| **membro** (empreendedora) | `/painel` — perfil, feed, escambo, divulgação, mural | `lara@encontro.me` / `membro-local` |

> Troque as senhas padrão em produção. O superadmin pode ser criado/garantido por env: `SUPERADMIN_EMAIL` + `SUPERADMIN_SENHA`.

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

## Deploy (Railway)

Serviço Node, `engines.node` já fixado em `22.x`. Montar um **volume** para `data/` (banco + uploads sobrevivem a deploy) e definir `DB_PATH=/data/encontrome.sqlite`, `CANONICAL_HOST` e `SUPERADMIN_*`. Cloudflare na frente, como nos outros sites.
