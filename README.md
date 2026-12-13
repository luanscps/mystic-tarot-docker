# mystic-tarot-docker

Empacotamento Docker do [shielyule/mystic-tarot](https://github.com/shielyule/mystic-tarot) (React + Express + PostgreSQL), com HTTPS via Caddy e persistencia dos decks customizados.

Este repositorio **nao contem o codigo do app**: o `Dockerfile` clona o repositorio original no build (`UPSTREAM_REF`, padrao `main`), aplica um patch de persistencia em `server/storage.ts` e gera a imagem.

## O que sobe

| Servico | Funcao |
|---|---|
| `db` | PostgreSQL 16 (usuarios e sessoes) |
| `tarot` | App Node 20 na porta interna 5000 |
| `caddy` | HTTPS (`tls internal`) na porta 443, restrito a redes privadas |

## Instalacao

```bash
git clone https://github.com/luanscps/mystic-tarot-docker.git
cd mystic-tarot-docker

cp .env.example .env
sed -i "s|^POSTGRES_PASSWORD=.*|POSTGRES_PASSWORD=$(openssl rand -hex 16)|" .env
sed -i "s|^SESSION_SECRET=.*|SESSION_SECRET=$(openssl rand -hex 32)|" .env
# preencha GEMINI_API_KEY (e FISH_API_KEY, se quiser a voz HAL)

mkdir -p uploads data && sudo chown 1000:1000 uploads data

docker compose up -d --build db tarot
docker compose logs -f tarot
docker compose exec tarot npx drizzle-kit push
docker compose up -d caddy
```

Aponte `tarot.lan` (edite o `Caddyfile` para outro nome) para o IP do host e acesse `https://tarot.lan`.

Para tirar o aviso do certificado, importe a CA do Caddy nos clientes:

```bash
docker compose cp caddy:/data/caddy/pki/authorities/local/root.crt ./caddy-root.crt
```

## Por que HTTPS e `sslmode=disable`

- Em producao o app usa cookie de sessao `secure`; sem HTTPS (ou `X-Forwarded-Proto: https`) o login nao persiste. O Caddy resolve isso.
- Em producao o `db.ts` forca SSL no Postgres. Como o Postgres do compose nao tem SSL, a `DATABASE_URL` usa `?sslmode=disable`.

## Persistencia

O app original guarda decks, cartas, uploads e leituras simples em memoria (`MemStorage`). O patch `patches/storage-persist.ts` grava um snapshot JSON em `./data/storage.json` a cada alteracao e recarrega no boot.

- Funciona com uma unica instancia.
- O deck Rider-Waite padrao e recriado da pasta `Cards-png` a cada boot (IDs novos).
- Imagens enviadas ficam em `./uploads`.
- Usuarios e sessoes ficam no Postgres (volume `pgdata`).

## Seguranca

- O cadastro (`/api/auth/register`) e aberto e qualquer usuario logado acessa o CMS. Depois de criar sua conta, descomente o bloco `@registro` do `Caddyfile`.
- `/api/tarot-reading` e `/api/tts/speech` nao exigem login e consomem suas cotas de Gemini e Fish Audio. O Caddyfile ja limita o acesso a redes privadas.

## Operacao

```bash
docker compose ps
docker compose logs -f tarot
docker compose exec db pg_dump -U tarot tarot > backup_$(date +%F).sql
docker compose build --no-cache tarot && docker compose up -d tarot
```

Para fixar uma versao do app original, defina `UPSTREAM_REF` no `.env` (branch ou tag).

## Validacao

```bash
curl -ks https://tarot.lan/api/decks | head -c 300
curl -ks https://tarot.lan/api/auth/me
```

## Problemas comuns

| Sintoma | Causa | Correcao |
|---|---|---|
| `server does not support SSL` | SSL forcado no `db.ts` | Confirme `?sslmode=disable` na `DATABASE_URL` |
| Login retorna 200 e `/me` vem `null` | Cookie `secure` sem HTTPS | Acesse via `https://` pelo Caddy |
| Build falha no `test ... = 2` | O `storage.ts` upstream mudou | Ajuste o `sed` do Dockerfile ou fixe `UPSTREAM_REF` |
| Erro de permissao em `uploads` ou `data` | UID 1000 do container | `sudo chown 1000:1000 uploads data` |
| 503 em rotas de CMS | Sem `DATABASE_URL` | Verifique `docker compose exec tarot printenv DATABASE_URL` |

## Licenca

O app original e MIT (shielyule/mystic-tarot). Estes arquivos de empacotamento seguem a mesma licenca.
