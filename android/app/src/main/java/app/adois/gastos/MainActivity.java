package app.adois.gastos;

import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.ComponentName;
import android.content.Intent;
import android.graphics.Typeface;
import android.net.Uri;
import android.os.Bundle;
import android.os.PowerManager;
import android.provider.Settings;
import android.text.InputType;
import android.util.TypedValue;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.CheckBox;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Random;

/** Tela única: endereço do A Dois, acesso às notificações, bancos, teste e últimos envios. */
public class MainActivity extends Activity {
    private LinearLayout raiz;
    private EditText campo;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        receberLink(getIntent());
    }

    @Override
    protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        setIntent(i);
        receberLink(i);
    }

    @Override
    protected void onResume() {
        super.onResume();
        desenhar();
        if (Envio.naFila(this) > 0) Envio.FILA.execute(() -> Envio.esvaziarFila(getApplicationContext()));
    }

    /** Botão "Abrir no app de gastos" do A Dois: adois://gasto?url=ENDEREÇO */
    private void receberLink(Intent i) {
        Uri u = i == null ? null : i.getData();
        if (u == null || !"adois".equals(u.getScheme())) return;
        String url = u.getQueryParameter("url");
        if (Envio.enderecoValido(url)) {
            Envio.prefs(this).edit().putString("url", url).apply();
            aviso("Endereço recebido do A Dois.");
        } else {
            aviso("O link não trouxe um endereço válido. Copie o endereço no A Dois e cole aqui.");
        }
    }

    private boolean temAcesso() {
        String s = Settings.Secure.getString(getContentResolver(), "enabled_notification_listeners");
        return s != null && s.contains(new ComponentName(this, Leitor.class).flattenToString());
    }

    // ---------- tela ----------
    private void desenhar() {
        ScrollView sv = new ScrollView(this);
        sv.setFitsSystemWindows(true);
        raiz = new LinearLayout(this);
        raiz.setOrientation(LinearLayout.VERTICAL);
        int p = dp(20);
        raiz.setPadding(p, p, p, p);
        sv.addView(raiz);
        setContentView(sv);

        texto("Quando o banco avisar que você gastou, este app manda o aviso para o A Dois, e o gasto aparece em "
            + "Finanças › Gastos para você lançar com um toque. Só vão as notificações dos apps marcados abaixo "
            + "que mostram um valor em R$. As outras não saem do celular.", false);

        // 1. endereço
        titulo("1. Endereço do A Dois");
        String url = Envio.endereco(this);
        boolean ok = Envio.enderecoValido(url);
        texto(ok ? "Pronto. Os gastos vão para o seu A Dois." :
            "No A Dois, abra Mais › Ajustes › Gastos automáticos e toque em \"Abrir no app de gastos\". "
            + "Ou copie o endereço de lá e cole aqui.", !ok);
        campo = new EditText(this);
        campo.setHint("https://….supabase.co/functions/v1/gasto?k=…");
        campo.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        campo.setSingleLine(false);
        campo.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
        campo.setText(url);
        raiz.addView(campo);
        linha(botao("Colar", v -> colar()), botao("Salvar", v -> salvar()));

        // 2. acesso
        titulo("2. Acesso às notificações");
        boolean acesso = temAcesso();
        texto(acesso ? "Permitido. O app está lendo as notificações dos bancos." :
            "Ainda não permitido. Toque em Permitir e ligue \"A Dois · Gastos\" na lista.", !acesso);
        if (!acesso) {
            raiz.addView(botao("Permitir", v -> startActivity(new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS))));
            texto("Se o Android disser que é uma \"configuração restrita\": toque em Informações do app, depois no menu ⋮ "
                + "do canto, em \"Permitir configurações restritas\", e volte para Permitir.", false);
            raiz.addView(botao("Informações do app", v -> startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                Uri.parse("package:" + getPackageName())))));
        }

        // bateria: a economia de bateria corta a internet do app em segundo plano e o gasto fica preso no celular
        if (!semLimiteDeBateria()) {
            titulo("Bateria");
            texto("A economia de bateria pode segurar os gastos no celular. Toque em Liberar e escolha Permitir.", true);
            raiz.addView(botao("Liberar", v -> liberarBateria()));
        }

        // 3. bancos
        titulo("3. Bancos e carteiras");
        texto("Desmarque os que você não quer repassar.", false);
        Map<String, List<String>> porNome = new LinkedHashMap<>();
        for (String[] bco : Envio.BANCOS) porNome.computeIfAbsent(bco[1], k -> new ArrayList<>()).add(bco[0]);
        for (Map.Entry<String, List<String>> e : porNome.entrySet()) {
            CheckBox cb = new CheckBox(this);
            cb.setText(e.getKey());
            cb.setChecked(!Envio.conjunto(this, "desligados").contains(e.getValue().get(0)));
            cb.setOnCheckedChangeListener((x, sim) -> { for (String pre : e.getValue()) Envio.marcar(this, "desligados", pre, !sim); });
            raiz.addView(cb);
        }
        List<String> outros = new ArrayList<>(Envio.conjunto(this, "vistos"));
        outros.addAll(Envio.conjunto(this, "extras"));
        List<String> feitos = new ArrayList<>();
        boolean cabecalho = false;
        for (String pkg : outros) {
            if (feitos.contains(pkg) || Envio.bancoDe(pkg) != null) continue;
            feitos.add(pkg);
            if (!cabecalho) {
                texto("Outros apps que mostraram valores em R$. Marque se for o app do seu banco:", false);
                cabecalho = true;
            }
            CheckBox cb = new CheckBox(this);
            cb.setText(Envio.nomeDoApp(this, pkg));
            cb.setChecked(Envio.conjunto(this, "extras").contains(pkg));
            cb.setOnCheckedChangeListener((x, sim) -> Envio.marcar(this, "extras", pkg, sim));
            raiz.addView(cb);
        }
        if (!cabecalho) texto("Seu banco não está na lista? Quando ele mandar uma notificação com valor em R$, ele aparece aqui para você marcar.", false);

        // 4. teste
        titulo("4. Testar");
        raiz.addView(botao("Enviar um gasto de teste", v -> testar()));

        // histórico
        titulo("Últimos envios");
        int fila = Envio.naFila(this);
        if (fila > 0) texto(fila + (fila == 1 ? " aviso guardado" : " avisos guardados") + " esperando internet.", true);
        String h = Envio.prefs(this).getString("historico", "");
        texto(h.isEmpty() ? "Nada enviado ainda." : h, false);
    }

    private boolean semLimiteDeBateria() {
        PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE);
        return pm == null || pm.isIgnoringBatteryOptimizations(getPackageName());
    }

    private void liberarBateria() {
        try {
            startActivity(new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + getPackageName())));
        } catch (Exception e) {
            // alguns celulares não têm o pedido direto: abre a lista de apps da bateria
            try { startActivity(new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)); }
            catch (Exception e2) { aviso("Abra Configurações › Bateria e tire o A Dois · Gastos da economia."); }
        }
    }

    private void colar() {
        ClipboardManager cm = (ClipboardManager) getSystemService(CLIPBOARD_SERVICE);
        ClipData d = cm == null ? null : cm.getPrimaryClip();
        if (d != null && d.getItemCount() > 0 && d.getItemAt(0).getText() != null) {
            campo.setText(d.getItemAt(0).getText().toString().trim());
            salvar();
        } else aviso("Nada copiado. Copie o endereço no A Dois primeiro.");
    }

    private void salvar() {
        String u = campo.getText().toString().trim();
        if (!Envio.enderecoValido(u)) { aviso("Esse não é o endereço do A Dois. Copie de novo em Ajustes › Gastos automáticos."); return; }
        Envio.prefs(this).edit().putString("url", u).apply();
        aviso("Endereço salvo.");
        desenhar();
    }

    private void testar() {
        String url = Envio.endereco(this);
        if (!Envio.enderecoValido(url)) { aviso("Salve o endereço primeiro."); return; }
        String centavos = String.valueOf(10 + new Random().nextInt(90));
        Envio.FILA.execute(() -> {
            String msg;
            try {
                String r = Envio.enviar(url, "teste", "Compra aprovada", "Compra de R$ 1," + centavos + " aprovada em TESTE DO A DOIS");
                msg = Envio.resumo(r, "Teste");
            } catch (Exception e) {
                msg = "Teste: sem conexão com o A Dois. Confira a internet.";
            }
            Envio.historico(getApplicationContext(), msg);
            String fim = msg;
            runOnUiThread(() -> { aviso(fim); desenhar(); });
        });
    }

    // ---------- peças da tela ----------
    private void titulo(String t) {
        TextView v = new TextView(this);
        v.setText(t);
        v.setTypeface(Typeface.DEFAULT_BOLD);
        v.setTextSize(TypedValue.COMPLEX_UNIT_SP, 18);
        v.setPadding(0, dp(22), 0, dp(6));
        raiz.addView(v);
    }

    private void texto(String t, boolean destaque) {
        TextView v = new TextView(this);
        v.setText(t);
        v.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15);
        v.setPadding(0, dp(4), 0, dp(4));
        if (destaque) v.setTextColor(0xFFC2185B);
        raiz.addView(v);
    }

    private Button botao(String t, View.OnClickListener l) {
        Button b = new Button(this);
        b.setText(t);
        b.setAllCaps(false);
        b.setOnClickListener(l);
        return b;
    }

    private void linha(View... vs) {
        LinearLayout l = new LinearLayout(this);
        l.setOrientation(LinearLayout.HORIZONTAL);
        for (View v : vs) l.addView(v, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));
        raiz.addView(l);
    }

    private void aviso(String t) { Toast.makeText(this, t, Toast.LENGTH_LONG).show(); }

    private int dp(int v) { return Math.round(v * getResources().getDisplayMetrics().density); }
}
