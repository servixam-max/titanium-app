package com.servixam.titanium;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;
import androidx.core.app.NotificationCompat;

/**
 * Notificación persistente del entreno activo (F13.6).
 *
 * Corre como servicio en primer plano para que Android no la mate con la
 * pantalla apagada. Sus botones («Completar serie», «Saltar descanso» y
 * «Terminar») vuelven a este servicio con ACTION_CONTROL, que despacha la
 * acción al plugin para que la web la ejecute.
 */
public class WorkoutNotificationService extends Service {

    public static final String ACTION_SHOW =
        "com.servixam.titanium.action.WORKOUT_SHOW";
    public static final String ACTION_CONTROL =
        "com.servixam.titanium.action.WORKOUT_CONTROL";
    public static final String EXTRA_TITLE = "title";
    public static final String EXTRA_TEXT = "text";
    public static final String EXTRA_RESTING = "resting";
    public static final String EXTRA_CONTROL = "control";

    private static final String CHANNEL_ID = "entreno_activo";
    private static final int NOTIFICATION_ID = 7401;

    @Override
    public void onCreate() {
        super.onCreate();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel canal = new NotificationChannel(
                CHANNEL_ID,
                "Entreno activo",
                NotificationManager.IMPORTANCE_DEFAULT
            );
            canal.setSound(null, null);
            canal.enableVibration(false);
            canal.setShowBadge(false);
            // En Android 16 el candado oculta las notificaciones de importancia
            // baja (LOW): con DEFAULT y visibilidad pública la tarjeta del
            // entreno sí aparece en la pantalla de bloqueo con sus botones.
            canal.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            NotificationManager manager = getSystemService(NotificationManager.class);
            if (manager != null) {
                manager.createNotificationChannel(canal);
            }
        }
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && ACTION_CONTROL.equals(intent.getAction())) {
            String control = intent.getStringExtra(EXTRA_CONTROL);
            WorkoutControlPlugin.despacharAccion(control);
            return START_NOT_STICKY;
        }

        String titulo = intent != null ? intent.getStringExtra(EXTRA_TITLE) : null;
        if (titulo == null || titulo.isEmpty()) titulo = "FORTIXAM";
        String texto = intent != null ? intent.getStringExtra(EXTRA_TEXT) : null;
        if (texto == null) texto = "";
        boolean descansando =
            intent != null && intent.getBooleanExtra(EXTRA_RESTING, false);

        Notification notificacion = construirNotificacion(titulo, texto, descansando);

        if (Build.VERSION.SDK_INT >= 34) {
            startForeground(
                NOTIFICATION_ID,
                notificacion,
                ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE
            );
        } else {
            startForeground(NOTIFICATION_ID, notificacion);
        }

        return START_NOT_STICKY;
    }

    private Notification construirNotificacion(
        String titulo,
        String texto,
        boolean descansando
    ) {
        Intent abrir = new Intent(this, MainActivity.class);
        PendingIntent contenido = PendingIntent.getActivity(
            this,
            0,
            abrir,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );

        NotificationCompat.Builder builder = new NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle(titulo)
            .setContentText(texto)
            .setSmallIcon(R.drawable.ic_workout)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setSilent(true)
            .setShowWhen(false)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setCategory("workout")
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
            .setContentIntent(contenido);

        builder.addAction(
            0,
            "Completar serie",
            pendienteControl(1, "complete")
        );
        if (descansando) {
            builder.addAction(
                0,
                "Saltar descanso",
                pendienteControl(2, "skipRest")
            );
        }
        builder.addAction(0, "Terminar", pendienteControl(3, "finish"));

        return builder.build();
    }

    private PendingIntent pendienteControl(int requestCode, String control) {
        Intent intent = new Intent(this, WorkoutNotificationService.class);
        intent.setAction(ACTION_CONTROL);
        intent.putExtra(EXTRA_CONTROL, control);
        return PendingIntent.getService(
            this,
            requestCode,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }

    @Override
    public void onDestroy() {
        super.onDestroy();
        stopForeground(STOP_FOREGROUND_REMOVE);
        NotificationManager manager =
            (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (manager != null) {
            manager.cancel(NOTIFICATION_ID);
        }
        WorkoutControlPlugin.servicioDetenido();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
