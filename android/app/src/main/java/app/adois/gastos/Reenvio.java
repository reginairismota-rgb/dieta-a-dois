package app.adois.gastos;

import android.app.job.JobParameters;
import android.app.job.JobService;

/**
 * Reenvia os avisos que ficaram guardados (sem internet ou com a economia de bateria cortando a rede).
 * O Android roda este serviço quando houver conexão, sem esperar outra notificação do banco.
 */
public class Reenvio extends JobService {
    @Override
    public boolean onStartJob(JobParameters params) {
        Envio.FILA.execute(() -> {
            Envio.esvaziarFila(getApplicationContext());
            // se ainda sobrou algo, pede para o Android tentar de novo mais tarde
            jobFinished(params, Envio.naFila(getApplicationContext()) > 0);
        });
        return true;
    }

    @Override
    public boolean onStopJob(JobParameters params) {
        return Envio.naFila(getApplicationContext()) > 0;
    }
}
