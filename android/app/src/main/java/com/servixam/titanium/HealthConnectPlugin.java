package com.servixam.titanium;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.os.Build;
import androidx.activity.result.ActivityResult;
import androidx.activity.result.contract.ActivityResultContract;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.Set;

/**
 * Puente con Health Connect (F13.2).
 *
 * La web decide qué se escribe; este plugin solo comprueba disponibilidad y
 * permiso, pide el permiso cuando el usuario enciende el interruptor y escribe
 * la sesión. Todo el trabajo con la librería vive en HealthConnectBridge, que
 * no se carga en Android 7/8 (minSdk 24) donde Health Connect no existe.
 */
@CapacitorPlugin(name = "HealthConnect")
public class HealthConnectPlugin extends Plugin {

    private ActivityResultContract<Set<String>, Set<String>> contratoPermisos;

    @PluginMethod
    public void status(PluginCall call) {
        if (Build.VERSION.SDK_INT < 26) {
            noDisponible(call);
            return;
        }
        HealthConnectBridge.status(getContext(), call);
    }

    @PluginMethod
    public void requestPermissions(PluginCall call) {
        if (Build.VERSION.SDK_INT < 26) {
            noDisponible(call);
            return;
        }

        if (!HealthConnectBridge.disponible(getContext())) {
            noDisponible(call);
            return;
        }

        try {
            contratoPermisos = HealthConnectBridge.contratoPermisos();
            Intent intent = contratoPermisos.createIntent(getContext(), HealthConnectBridge.PERMISOS);

            // ActivityResultLauncher.launch debe salir del hilo principal; los
            // métodos de plugin corren en el hilo "CapacitorPlugins".
            getActivity().runOnUiThread(() -> {
                try {
                    startActivityForResult(call, intent, "resultadoPermiso");
                } catch (ActivityNotFoundException | IllegalStateException e) {
                    JSObject resultado = new JSObject();
                    resultado.put("granted", false);
                    resultado.put("reason", "unavailable");
                    call.resolve(resultado);
                }
            });
        } catch (Throwable e) {
            JSObject resultado = new JSObject();
            resultado.put("granted", false);
            resultado.put("reason", "unavailable");
            call.resolve(resultado);
        }
    }

    @ActivityCallback
    private void resultadoPermiso(PluginCall call, ActivityResult result) {
        if (call == null) return;

        boolean concedido = false;
        try {
            if (contratoPermisos != null && result != null) {
                Set<String> otorgados = contratoPermisos.parseResult(
                    result.getResultCode(),
                    result.getData()
                );
                concedido = otorgados != null && otorgados.containsAll(HealthConnectBridge.PERMISOS);
            }
        } catch (Throwable ignored) {
            // Un resultado ilegible se trata como permiso denegado.
        }

        JSObject resultado = new JSObject();
        resultado.put("granted", concedido);
        call.resolve(resultado);
    }

    @PluginMethod
    public void saveWorkout(PluginCall call) {
        if (Build.VERSION.SDK_INT < 26) {
            respuesta(call, false, "unavailable");
            return;
        }

        String inicio = call.getString("startTime");
        String fin = call.getString("endTime");
        Double calorias = call.getDouble("caloriesKcal");
        Integer tipo = call.getInt("exerciseType", 0);
        String titulo = call.getString("title", "Entrenamiento FORTIXAM");
        String clientRecordId = call.getString("clientRecordId");

        if (inicio == null || fin == null || calorias == null || clientRecordId == null) {
            respuesta(call, false, "invalid_payload");
            return;
        }

        HealthConnectBridge.saveWorkout(
            getContext(),
            call,
            inicio,
            fin,
            calorias,
            tipo,
            titulo,
            clientRecordId
        );
    }

    private void noDisponible(PluginCall call) {
        JSObject resultado = new JSObject();
        resultado.put("available", false);
        resultado.put("granted", false);
        resultado.put("sdkStatus", 1);
        call.resolve(resultado);
    }

    private void respuesta(PluginCall call, boolean ok, String motivo) {
        JSObject resultado = new JSObject();
        resultado.put("ok", ok);
        if (motivo != null) resultado.put("reason", motivo);
        call.resolve(resultado);
    }
}
