package app.adois.gastos;

import android.app.Notification;
import android.os.Bundle;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;

/**
 * Recebe as notificações do celular (com a permissão "acesso às notificações") e repassa as dos bancos
 * que mostram um valor em R$. As outras são ignoradas aqui mesmo: o texto delas não sai do celular.
 */
public class Leitor extends NotificationListenerService {
    @Override
    public void onNotificationPosted(StatusBarNotification sbn) {
        try {
            String pkg = sbn.getPackageName();
            if (pkg == null || pkg.equals(getPackageName())) return;
            Notification n = sbn.getNotification();
            if (n == null || (n.flags & Notification.FLAG_GROUP_SUMMARY) != 0) return;
            Bundle e = n.extras;
            if (e == null) return;
            String titulo = texto(e.getCharSequence(Notification.EXTRA_TITLE));
            String corpo = texto(e.getCharSequence(Notification.EXTRA_BIG_TEXT));
            if (corpo.isEmpty()) corpo = texto(e.getCharSequence(Notification.EXTRA_TEXT));
            if (!(titulo + " " + corpo).contains("R$")) return;
            Envio.notificacao(this, pkg, titulo, corpo);
        } catch (Exception ignored) {
            // uma notificação estranha nunca pode derrubar o leitor
        }
    }

    @Override
    public void onListenerConnected() {
        Envio.FILA.execute(() -> Envio.esvaziarFila(getApplicationContext()));
    }

    private static String texto(CharSequence s) { return s == null ? "" : s.toString().trim(); }
}
