package app.adois.gastos;

import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

/** O A Dois (site publicado) dentro do app, com o plugin nativo dos gastos automáticos. */
public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(GastosPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
    }

    /** Chamado também na abertura (BridgeActivity.load), com o intent que abriu o app. */
    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        receberLink(intent);
    }

    /** Link antigo "Abrir no app de gastos": adois://gasto?url=ENDEREÇO */
    private void receberLink(Intent i) {
        Uri u = i == null ? null : i.getData();
        if (u == null || !"adois".equals(u.getScheme())) return;
        String url = u.getQueryParameter("url");
        if (Envio.enderecoValido(url)) Envio.prefs(this).edit().putString("url", url).apply();
    }
}
