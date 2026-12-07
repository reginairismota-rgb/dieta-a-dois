package app.adois.gastos;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Ponte entre a tela Ajustes › Gastos automáticos (js/captura.js) e o leitor de notificações dos bancos.
 * No JavaScript: window.Capacitor.Plugins.Gastos.
 */
@CapacitorPlugin(name = "Gastos")
public class GastosPlugin extends Plugin {

    @Override
    public void load() {
        // canal dos avisos do Firebase (Android 8+): sem ele, o Android usa um canal genérico "Diversos"
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationManager nm = (NotificationManager) getContext().getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) nm.createNotificationChannel(new NotificationChannel("avisos",
                getContext().getString(R.string.canal_avisos), NotificationManager.IMPORTANCE_HIGH));
        }
    }

    /** Tudo o que a tela precisa mostrar. */
    @PluginMethod
    public void estado(PluginCall call) {
        Context c = getContext();
        JSObject r = new JSObject();
        String url = Envio.endereco(c);
        r.put("url", url);
        r.put("enderecoOk", Envio.enderecoValido(url));
        r.put("acesso", temAcesso());
        r.put("bateria", semLimiteDeBateria());
        r.put("firebase", c.getResources().getIdentifier("google_app_id", "string", c.getPackageName()) != 0);

        Map<String, List<String>> porNome = new LinkedHashMap<>();
        for (String[] b : Envio.BANCOS) porNome.computeIfAbsent(b[1], k -> new ArrayList<>()).add(b[0]);
        JSArray bancos = new JSArray();
        for (Map.Entry<String, List<String>> e : porNome.entrySet()) {
            JSObject b = new JSObject();
            b.put("nome", e.getKey());
            b.put("on", !Envio.conjunto(c, "desligados").contains(e.getValue().get(0)));
            bancos.put(b);
        }
        r.put("bancos", bancos);

        List<String> todos = new ArrayList<>(Envio.conjunto(c, "vistos"));
        todos.addAll(Envio.conjunto(c, "extras"));
        List<String> feitos = new ArrayList<>();
        JSArray outros = new JSArray();
        for (String pkg : todos) {
            if (feitos.contains(pkg) || Envio.bancoDe(pkg) != null) continue;
            feitos.add(pkg);
            JSObject o = new JSObject();
            o.put("pkg", pkg);
            o.put("nome", Envio.nomeDoApp(c, pkg));
            o.put("on", Envio.conjunto(c, "extras").contains(pkg));
            outros.put(o);
        }
        r.put("outros", outros);
        r.put("fila", Envio.naFila(c));
        r.put("historico", Envio.prefs(c).getString("historico", ""));
        call.resolve(r);
    }

    /** Guarda o endereço pessoal (a tela manda sozinha quando o busca no banco). */
    @PluginMethod
    public void salvarEndereco(PluginCall call) {
        String url = call.getString("url", "");
        if (!Envio.enderecoValido(url)) { call.reject("endereço inválido"); return; }
        Envio.prefs(getContext()).edit().putString("url", url).apply();
        Context app = getContext().getApplicationContext();
        if (Envio.naFila(app) > 0) Envio.FILA.execute(() -> Envio.esvaziarFila(app));
        call.resolve();
    }

    /** Liga ou desliga um banco conhecido (pelo nome mostrado) ou outro app (pelo pacote). */
    @PluginMethod
    public void marcar(PluginCall call) {
        Context c = getContext();
        boolean on = Boolean.TRUE.equals(call.getBoolean("on", true));
        String nome = call.getString("nome"), pkg = call.getString("pkg");
        if (nome != null) {
            for (String[] b : Envio.BANCOS) if (b[1].equals(nome)) Envio.marcar(c, "desligados", b[0], !on);
        } else if (pkg != null) {
            Envio.marcar(c, "extras", pkg, on);
        }
        call.resolve();
    }

    @PluginMethod
    public void abrirAcesso(PluginCall call) {
        abrir(new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS), call);
    }

    @PluginMethod
    public void abrirInfo(PluginCall call) {
        abrir(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getContext().getPackageName())), call);
    }

    @PluginMethod
    public void liberarBateria(PluginCall call) {
        try {
            getActivity().startActivity(new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS,
                Uri.parse("package:" + getContext().getPackageName())));
            call.resolve();
        } catch (Exception e) {
            // alguns celulares não têm o pedido direto: abre a lista de apps da bateria
            abrir(new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS), call);
        }
    }

    private void abrir(Intent i, PluginCall call) {
        try { getActivity().startActivity(i); call.resolve(); }
        catch (Exception e) { call.reject("não abriu"); }
    }

    private boolean temAcesso() {
        String s = Settings.Secure.getString(getContext().getContentResolver(), "enabled_notification_listeners");
        return s != null && s.contains(new ComponentName(getContext(), Leitor.class).flattenToString());
    }

    private boolean semLimiteDeBateria() {
        PowerManager pm = (PowerManager) getContext().getSystemService(Context.POWER_SERVICE);
        return pm == null || pm.isIgnoringBatteryOptimizations(getContext().getPackageName());
    }
}
