#!/usr/bin/env bash
# Testa os arquivos SQL em um PostgreSQL descartável, na sua máquina.
# Precisa do PostgreSQL instalado (initdb, pg_ctl e psql) e de um usuário comum (não root).
# Uso: supabase/testes/rodar.sh
set -euo pipefail
cd "$(dirname "$0")/.."
pasta=$(mktemp -d)
trap 'pg_ctl -D "$pasta/db" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$pasta"' EXIT
initdb -D "$pasta/db" -A trust >/dev/null 2>&1
pg_ctl -D "$pasta/db" -o "-p 5499 -k $pasta -c listen_addresses=" -l "$pasta/log" -w start >/dev/null
rodar() { echo "— $1"; psql -h "$pasta" -p 5499 -d postgres -X -q -v ON_ERROR_STOP=1 -f "$1" 2>&1 \
  | sed -nE 's/^psql:[^ ]+ (NOTICE:  ok|ERROR|FATAL)/\1/p; /^ERROR/p'; return "${PIPESTATUS[0]}"; }
rodar testes/simular-supabase.sql
for arquivo in esquema estrutura malha tipos-e-grupos; do rodar "$arquivo.sql"; done
rodar testes/dados-antigos.sql
rodar agencias.sql
rodar agencias.sql          # rodar de novo não pode estragar nada
rodar testes/agencias.sql
rodar textos.sql            # não muda nada em quem já tem os textos
rodar agencias.sql          # nem depois, com duas agências
rodar contatos-vendas.sql
rodar contatos-vendas.sql   # rodar de novo não apaga nada
rodar testes/contatos-vendas.sql
rodar participantes.sql
rodar testes/participantes.sql
rodar imagens.sql
rodar imagens.sql           # rodar de novo não apaga nada
rodar testes/imagens.sql
rodar fotos.sql
rodar fotos.sql             # rodar de novo não apaga nada
rodar testes/fotos.sql
rodar credenciamento.sql
rodar credenciamento.sql    # rodar de novo não apaga nada
rodar testes/credenciamento.sql
rodar confirmacao.sql
rodar confirmacao.sql       # rodar de novo não apaga nada
rodar testes/confirmacao.sql
rodar recebimento.sql
rodar recebimento.sql       # rodar de novo não apaga nada
rodar testes/recebimento.sql
rodar links-das-pastas.sql
rodar links-das-pastas.sql  # rodar de novo não apaga nada
rodar testes/links-das-pastas.sql
rodar transfer.sql
rodar transfer.sql          # rodar de novo não apaga nada
rodar testes/transfer.sql
rodar agencias.sql          # a conferência final aceita as tabelas novas
rodar exemplos.sql
for arquivo in esquema estrutura malha tipos-e-grupos; do
  if rodar "$arquivo.sql"; then echo "FALHOU: $arquivo.sql rodou depois do agencias.sql"; exit 1; fi
done
echo "Tudo certo."
