/* ============================================================
   CONSTELA EVENTOS — Configuração do banco (Supabase)
   ------------------------------------------------------------
   Cole aqui os dados do SEU projeto. No painel do Supabase:
     Project Settings → API (ou "Data API" / "API Keys")
       - Project URL                → SUPABASE_URL
       - chave "anon public" ou
         "publishable" (sb_publishable_...) → SUPABASE_CHAVE_PUBLICA

   ✅ A chave PÚBLICA pode ficar no site: ela só deixa
      "bater na porta". Quem decide o que cada um vê são as
      regras de acesso (RLS) do arquivo supabase/esquema.sql.

   ⛔ NUNCA coloque aqui a chave "service_role" / "secret"
      (sb_secret_...). Ela passa por cima de todas as regras:
      quem a tivesse poderia ler e apagar TUDO.
   ============================================================ */
// Enquanto estiver com os textos abaixo, o site roda no modo
// demonstração (js/demo.js), com dados fictícios.
const SUPABASE_URL = 'https://SEU-PROJETO.supabase.co';
const SUPABASE_CHAVE_PUBLICA = 'COLE-AQUI';
