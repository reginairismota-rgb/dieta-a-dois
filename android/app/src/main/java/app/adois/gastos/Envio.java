package app.adois.gastos;

import android.app.job.JobInfo;
import android.app.job.JobScheduler;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Configuração (endereço e bancos escolhidos), envio para a Edge Function "gasto", fila sem internet e histórico. */
final class Envio {
    private Envio() {}

    /** Apps de banco e carteira já conhecidos: começo do nome do pacote → nome mostrado. */
    static final String[][] BANCOS = {
        {"com.nu.production", "Nubank"},
        {"com.itau", "Itaú"},
        {"com.bradesco", "Bradesco"},
        {"br.com.bradesco", "Bradesco"},
        {"com.santander", "Santander"},
        {"br.com.santander", "Santander"},
        {"br.com.intermedium", "Inter"},
        {"com.c6bank", "C6 Bank"},
        {"com.picpay", "PicPay"},
        {"com.mercadopago", "Mercado Pago"},
        {"br.com.gabba.Caixa", "Caixa"},
        {"br.com.bb.android", "Banco do Brasil"},
        {"com.google.android.apps.walletnfcrel", "Google Wallet"},
        {"com.samsung.android.spay", "Samsung Wallet"},
    };

    static final ExecutorService FILA = Executors.newSingleThreadExecutor();
    private static final String P = "gastos";
    private static final Map<String, Long> RECENTES = new LinkedHashMap<>();

    static SharedPreferences prefs(Context c) { return c.getSharedPreferences(P, Context.MODE_PRIVATE); }

    static String endereco(Context c) { return prefs(c).getString("url", ""); }

    /** Aceita só o endereço do A Dois: https://....supabase.co/functions/v1/gasto?k=CHAVE */
    static boolean enderecoValido(String u) {
        return u != null && u.matches("https://[^\\s/]+/functions/v1/gasto\\?k=[A-Fa-f0-9]{32,}");
    }

    static String bancoDe(String pkg) {
        for (String[] b : BANCOS) if (pkg.startsWith(b[0])) return b[1];
        return null;
    }

    static Set<String> conjunto(Context c, String chave) { return new HashSet<>(prefs(c).getStringSet(chave, new HashSet<>())); }

    static void marcar(Context c, String chave, String valor, boolean sim) {
        Set<String> s = conjunto(c, chave);
        if (sim) s.add(valor); else s.remove(valor);
        prefs(c).edit().putStringSet(chave, s).apply();
    }

    /** Banco conhecido (a não ser que a pessoa tenha desmarcado) ou outro app que a pessoa marcou. */
    static boolean repassa(Context c, String pkg) {
        if (bancoDe(pkg) != null) return !conjunto(c, "desligados").contains(prefixo(pkg));
        return conjunto(c, "extras").contains(pkg);
    }

    static String prefixo(String pkg) {
        for (String[] b : BANCOS) if (pkg.startsWith(b[0])) return b[0];
        return pkg;
    }

    static String nomeDoApp(Context c, String pkg) {
        String banco = bancoDe(pkg);
        try {
            PackageManager pm = c.getPackageManager();
            ApplicationInfo ai = pm.getApplicationInfo(pkg, 0);
            return String.valueOf(pm.getApplicationLabel(ai));
        } catch (Exception e) {
            return banco != null ? banco : pkg;
        }
    }

    /** Chamado pelo leitor para cada notificação com "R$". */
    static void notificacao(Context c, String pkg, String titulo, String texto) {
        if (!repassa(c, pkg)) {
            // guarda só o nome do app (nunca o texto), para a pessoa poder marcá-lo na tela
            if (bancoDe(pkg) == null) marcar(c, "vistos", pkg, true);
            return;
        }
        // o Android às vezes repete a mesma notificação (atualização, agrupamento): manda uma vez só
        String chave = pkg + "|" + titulo + "|" + texto;
        long agora = System.currentTimeMillis();
        synchronized (RECENTES) {
            RECENTES.values().removeIf(t -> agora - t > 120_000);
            if (RECENTES.containsKey(chave)) return;
            RECENTES.put(chave, agora);
        }
        String url = endereco(c);
        if (url.isEmpty()) return;
        Context app = c.getApplicationContext();
        FILA.execute(() -> {
            esvaziarFila(app);
            enviarOuGuardar(app, url, pkg, titulo, texto);
        });
    }

    private static void enviarOuGuardar(Context c, String url, String pkg, String titulo, String texto) {
        try {
            String r = enviar(url, pkg, titulo, texto);
            historico(c, resumo(r, nomeDoApp(c, pkg)));
        } catch (Exception e) {
            guardar(c, pkg, titulo, texto);
            agendarReenvio(c);
            historico(c, nomeDoApp(c, pkg) + ": sem conexão, fica guardado e vai sozinho quando a internet voltar");
        }
    }

    /** Manda para a Edge Function. Devolve o corpo da resposta; erro de rede ou do servidor vira exceção. */
    static String enviar(String url, String pkg, String titulo, String texto) throws Exception {
        JSONObject corpo = new JSONObject();
        corpo.put("app", pkg);
        corpo.put("title", titulo);
        corpo.put("text", texto);
        byte[] dados = corpo.toString().getBytes(StandardCharsets.UTF_8);
        Exception ultimo = null;
        for (int tentativa = 0; tentativa < 3; tentativa++) {
            if (tentativa > 0) Thread.sleep(2000L * tentativa);
            HttpURLConnection h = null;
            try {
                h = (HttpURLConnection) new URL(url).openConnection();
                h.setRequestMethod("POST");
                h.setConnectTimeout(15000);
                h.setReadTimeout(20000);
                h.setDoOutput(true);
                h.setRequestProperty("Content-Type", "application/json; charset=utf-8");
                try (OutputStream o = h.getOutputStream()) { o.write(dados); }
                int code = h.getResponseCode();
                String r = ler(code >= 400 ? h.getErrorStream() : h.getInputStream());
                if (code == 403) return "{\"erro\":\"endereço inválido: copie de novo no A Dois\"}";
                if (code == 404) return "{\"erro\":\"a função gasto não foi publicada no Supabase\"}";
                if (code >= 500) throw new Exception("servidor " + code);
                if (code >= 400) return "{\"erro\":\"erro " + code + "\"}";
                return r;
            } catch (Exception e) {
                ultimo = e;
            } finally {
                if (h != null) h.disconnect();
            }
        }
        throw ultimo;
    }

    private static String ler(InputStream in) throws Exception {
        if (in == null) return "";
        try (InputStream i = in) {
            ByteArrayOutputStream b = new ByteArrayOutputStream();
            byte[] buf = new byte[4096];
            int n;
            while ((n = i.read(buf)) > 0) b.write(buf, 0, n);
            return b.toString("UTF-8");
        }
    }

    /** Resposta da função → uma linha legível para o histórico. */
    static String resumo(String resposta, String app) {
        try {
            JSONObject j = new JSONObject(resposta);
            if (j.has("erro")) return app + ": " + j.getString("erro");
            if (j.has("error")) return app + ": " + j.getString("error");
            if (j.has("ignored")) return app + ": ignorado (" + j.getString("ignored") + ")";
            String valor = String.format(new Locale("pt", "BR"), "R$ %.2f", j.optDouble("amount", 0));
            String loja = j.optString("merchant", "");
            String status = j.optString("status");
            String st = "repetido".equals(status) ? "já tinha chegado" : "conta".equals(status) ? "conta fixa marcada como paga" : "enviado para revisão";
            return app + ": " + valor + (loja.isEmpty() ? "" : " em " + loja) + ", " + st;
        } catch (Exception e) {
            return app + ": resposta inesperada";
        }
    }

    // ---------- fila de notificações que não puderam ser enviadas (sem internet) ----------
    private static synchronized void guardar(Context c, String pkg, String titulo, String texto) {
        try {
            JSONArray fila = new JSONArray(prefs(c).getString("fila", "[]"));
            JSONObject o = new JSONObject();
            o.put("app", pkg); o.put("title", titulo); o.put("text", texto); o.put("t", System.currentTimeMillis());
            fila.put(o);
            while (fila.length() > 30) fila.remove(0);
            prefs(c).edit().putString("fila", fila.toString()).apply();
        } catch (Exception ignored) {}
    }

    static int naFila(Context c) {
        try { return new JSONArray(prefs(c).getString("fila", "[]")).length(); } catch (Exception e) { return 0; }
    }

    /** Envia o que ficou guardado, na ordem. Para no primeiro erro de rede. Roda fora da tela (na FILA). */
    static synchronized void esvaziarFila(Context c) {
        String url = endereco(c);
        if (url.isEmpty()) return;
        try {
            JSONArray fila = new JSONArray(prefs(c).getString("fila", "[]"));
            List<JSONObject> resto = new ArrayList<>();
            boolean caiu = false;
            for (int i = 0; i < fila.length(); i++) {
                JSONObject o = fila.getJSONObject(i);
                // guardado há mais de 3 dias: descarta
                if (caiu || System.currentTimeMillis() - o.optLong("t") > 3L * 86_400_000L) { if (caiu) resto.add(o); continue; }
                try {
                    String r = enviar(url, o.getString("app"), o.getString("title"), o.getString("text"));
                    historico(c, resumo(r, nomeDoApp(c, o.getString("app"))) + " (estava guardado)");
                } catch (Exception e) {
                    caiu = true;
                    resto.add(o);
                }
            }
            prefs(c).edit().putString("fila", new JSONArray(resto).toString()).apply();
            if (!resto.isEmpty()) agendarReenvio(c);
        } catch (Exception ignored) {}
    }

    /** Pede ao Android para rodar o Reenvio assim que houver internet (sem esperar outra notificação). */
    static void agendarReenvio(Context c) {
        try {
            JobScheduler js = (JobScheduler) c.getSystemService(Context.JOB_SCHEDULER_SERVICE);
            // já agendado (ou rodando): não substitui, para manter o intervalo crescente entre tentativas
            if (js == null || js.getPendingJob(1) != null) return;
            JobInfo job = new JobInfo.Builder(1, new ComponentName(c, Reenvio.class))
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                .setBackoffCriteria(60_000, JobInfo.BACKOFF_POLICY_EXPONENTIAL)
                .setPersisted(true)
                .build();
            js.schedule(job);
        } catch (Exception ignored) {}
    }

    // ---------- histórico (últimos envios, só neste celular) ----------
    static synchronized void historico(Context c, String linha) {
        String hora = new SimpleDateFormat("dd/MM HH:mm", Locale.getDefault()).format(new Date());
        String velho = prefs(c).getString("historico", "");
        StringBuilder novo = new StringBuilder(hora + " · " + linha);
        String[] l = velho.isEmpty() ? new String[0] : velho.split("\n");
        for (int i = 0; i < l.length && i < 14; i++) novo.append('\n').append(l[i]);
        prefs(c).edit().putString("historico", novo.toString()).apply();
    }
}
