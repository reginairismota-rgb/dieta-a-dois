package app.adois.gastos;

import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;

/** O A Dois (site publicado) dentro do app, com o plugin nativo dos gastos automáticos. */
public class MainActivity extends BridgeActivity {

    /**
     * Botão voltar: se o site ainda tem uma entrada de guarda (js/voltar.js), volta nela e responde true.
     * Usa o histórico da própria página porque WebView.canGoBack()/goBack() pulam entradas criadas sem toque,
     * como a que o site recria depois de cada voltar. Os testes leem este texto daqui (tests/app.test.cjs).
     */
    private static final String JS_VOLTAR = """
        (() => {
          const app = document.getElementById("app");
          if (!app || app.hidden || !history.state || !history.state.dad) return false;
          history.back();
          return true;
        })()
        """;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(GastosPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                voltar();
            }
        });
    }

    /** O site desfaz um nível por vez. Sem nada para desfazer, o app vai para o fundo, como no botão de início. */
    private void voltar() {
        WebView web = getBridge() == null ? null : getBridge().getWebView();
        if (web == null) {
            moveTaskToBack(true);
            return;
        }
        web.evaluateJavascript(JS_VOLTAR, voltou -> {
            if (!"true".equals(voltou)) moveTaskToBack(true);
        });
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
