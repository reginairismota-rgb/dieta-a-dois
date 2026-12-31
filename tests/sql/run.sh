#!/usr/bin/env bash
# Roda todos os scripts SQL num PostgreSQL de teste (simulando o Supabase) e testa os avisos.
# Usa as variáveis padrão do psql (PGHOST, PGPORT, PGUSER). Apaga e recria o banco "a_dois_teste".
set -euo pipefail
cd "$(dirname "$0")/../.."
P="psql -v ON_ERROR_STOP=1 -q -X"
$P -d postgres -c "drop database if exists a_dois_teste" -c "create database a_dois_teste"
$P -d a_dois_teste -f tests/sql/supabase-simulado.sql 2>&1 | grep -v "wal_level\|HINT" || true
for f in financas.sql dieta_padrao.sql alimentos_e_meta.sql casais.sql avisos_por_casal.sql casais.sql gastos_detectados.sql gastos_detectados.sql renda_por_mes.sql renda_por_mes.sql metas.sql metas.sql compras_preco.sql compras_preco.sql importar_ofx.sql importar_ofx.sql gastos_detectados.sql superserie.sql superserie.sql codigo_barras.sql codigo_barras.sql compras_quantidade.sql compras_quantidade.sql historico_precos.sql historico_precos.sql; do
  # pg_net e pg_cron são simulados pela supabase-simulado.sql
  grep -v "^create extension if not exists pg_cron\|^create extension if not exists pg_net" "$f" | $P -d a_dois_teste >/dev/null 2>&1 \
    || { echo "ERRO ao rodar $f"; grep -v "^create extension if not exists pg_cron\|^create extension if not exists pg_net" "$f" | $P -d a_dois_teste 2>&1 | grep -i error | head -5; exit 1; }
  echo "ok: $f"
done
$P -d a_dois_teste -f tests/sql/avisos.test.sql 2>&1 | sed -n 's/.*NOTICE:  //p;/FALHOU/p;/ERROR/p'
$P -d a_dois_teste -tAc "select 1" >/dev/null
