package com.servixam.titanium;

import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.view.KeyEvent;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.lang.ref.WeakReference;
import java.util.ArrayList;
import java.util.List;

/**
 * Control nativo del entreno (F13.6).
 *
 * Recibe de la web el título/texto de la notificación persistente y arranca
 * WorkoutNotificationService. Los botones de la notificación y las teclas de
 * volumen llegan aquí (vía despacharAccion / consumirTeclaVolumen) y se emiten
 * como eventos JS `action` y `volume`. Si la web no está lista, las acciones
 * se encolan y se entregan al llamar a `pending()`.
 */
@CapacitorPlugin(name = "WorkoutControl")
public class WorkoutControlPlugin extends Plugin {

    private static WeakReference<WorkoutControlPlugin> instancia =
        new WeakReference<>(null);

    private static boolean activo = false;
    private static boolean descansando = false;
    private static boolean volumenActivo = false;

    private static final List<String> accionesPendientes = new ArrayList<>();

    @Override
    public void load() {
        super.load();
        instancia = new WeakReference<>(this);
    }

    @Override
    protected void handleOnDestroy() {
        super.handleOnDestroy();
        WorkoutControlPlugin actual = instancia.get();
        if (actual == this) {
            instancia = new WeakReference<>(null);
        }
    }

    @PluginMethod
    public void start(PluginCall call) {
        mostrar(call);
    }

    @PluginMethod
    public void update(PluginCall call) {
        mostrar(call);
    }

    private void mostrar(PluginCall call) {
        String title = call.getString("title", "FORTIXAM");
        if (title == null || title.isEmpty()) title = "FORTIXAM";
        String text = call.getString("text", "");
        if (text == null) text = "";
        boolean resting = Boolean.TRUE.equals(call.getBoolean("resting", false));
        boolean volumeEnabled = !Boolean.FALSE.equals(
            call.getBoolean("volumeEnabled", true)
        );

        if (!NotificationManagerCompat.from(getContext()).areNotificationsEnabled()) {
            activo = false;
            descansando = false;
            volumenActivo = false;
            JSObject respuesta = new JSObject();
            respuesta.put("ok", false);
            respuesta.put("reason", "permission_denied");
            call.resolve(respuesta);
            return;
        }

        try {
            activo = true;
            descansando = resting;
            volumenActivo = volumeEnabled;

            Intent intent = new Intent(getContext(), WorkoutNotificationService.class);
            intent.setAction(WorkoutNotificationService.ACTION_SHOW);
            intent.putExtra(WorkoutNotificationService.EXTRA_TITLE, title);
            intent.putExtra(WorkoutNotificationService.EXTRA_TEXT, text);
            intent.putExtra(WorkoutNotificationService.EXTRA_RESTING, resting);

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                ContextCompat.startForegroundService(getContext(), intent);
            } else {
                getContext().startService(intent);
            }

            JSObject respuesta = new JSObject();
            respuesta.put("ok", true);
            call.resolve(respuesta);
        } catch (Throwable e) {
            activo = false;
            descansando = false;
            volumenActivo = false;
            JSObject respuesta = new JSObject();
            respuesta.put("ok", false);
            respuesta.put("reason", "start_failed");
            call.resolve(respuesta);
        }
    }

    @PluginMethod
    public void stop(PluginCall call) {
        activo = false;
        descansando = false;
        volumenActivo = false;
        try {
            getContext().stopService(
                new Intent(getContext(), WorkoutNotificationService.class)
            );
        } catch (Throwable ignored) {
            // Parar de más nunca debe fallar.
        }
        call.resolve();
    }

    @PluginMethod
    public void pending(PluginCall call) {
        JSArray acciones = new JSArray();
        synchronized (accionesPendientes) {
            for (String accion : accionesPendientes) {
                acciones.put(accion);
            }
            accionesPendientes.clear();
        }
        JSObject respuesta = new JSObject();
        respuesta.put("actions", acciones);
        call.resolve(respuesta);
    }

    /**
     * Se llama desde la notificación (servicio) con la acción pulsada. Si no
     * hay plugin vivo, la guarda para entregarla cuando la web vuelva.
     */
    public static void despacharAccion(String accion) {
        if (accion == null) return;
        if (!"complete".equals(accion) && !"skipRest".equals(accion) && !"finish".equals(accion)) {
            return;
        }

        final WorkoutControlPlugin plugin = instancia != null ? instancia.get() : null;
        if (plugin == null) {
            synchronized (accionesPendientes) {
                accionesPendientes.add(accion);
            }
            return;
        }

        final String accionValida = accion;
        new Handler(Looper.getMainLooper()).post(new Runnable() {
            @Override
            public void run() {
                try {
                    JSObject data = new JSObject();
                    data.put("action", accionValida);
                    plugin.notifyListeners("action", data);
                } catch (Throwable ignored) {
                    // Un fallo del WebView no debe tumbar el servicio.
                }
            }
        });
    }

    /**
     * Decide si una tecla de volumen se consume como control del entreno.
     *
     * Devuelve true tanto en ACTION_DOWN como en ACTION_UP para que el sistema
     * no cambie el volumen. Solo emite el evento en el primer ACTION_DOWN.
     */
    public static boolean consumirTeclaVolumen(int keyCode, int action, int repeatCount) {
        if (!activo || !volumenActivo) return false;

        final String tecla;
        if (keyCode == KeyEvent.KEYCODE_VOLUME_UP) {
            tecla = "up";
        } else if (keyCode == KeyEvent.KEYCODE_VOLUME_DOWN) {
            if (!descansando) return false;
            tecla = "down";
        } else {
            return false;
        }

        if (action == KeyEvent.ACTION_DOWN && repeatCount == 0) {
            final WorkoutControlPlugin plugin =
                instancia != null ? instancia.get() : null;
            if (plugin != null) {
                new Handler(Looper.getMainLooper()).post(new Runnable() {
                    @Override
                    public void run() {
                        try {
                            JSObject data = new JSObject();
                            data.put("key", tecla);
                            plugin.notifyListeners("volume", data);
                        } catch (Throwable ignored) {
                            // Un fallo del WebView no debe tumbar la entrada.
                        }
                    }
                });
            }
        }
        return true;
    }

    /** El servicio se ha detenido: se apaga el consumo de teclas y botones. */
    public static void servicioDetenido() {
        activo = false;
        descansando = false;
        volumenActivo = false;
    }
}
