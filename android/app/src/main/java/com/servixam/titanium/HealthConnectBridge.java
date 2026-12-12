package com.servixam.titanium;

import android.content.Context;
import androidx.activity.result.contract.ActivityResultContract;
import androidx.health.connect.client.HealthConnectClient;
import androidx.health.connect.client.PermissionController;
import androidx.health.connect.client.permission.HealthPermission;
import androidx.health.connect.client.records.ExerciseSessionRecord;
import androidx.health.connect.client.records.Record;
import androidx.health.connect.client.records.TotalCaloriesBurnedRecord;
import androidx.health.connect.client.records.metadata.Metadata;
import androidx.health.connect.client.response.InsertRecordsResponse;
import androidx.health.connect.client.units.Energy;
import com.getcapacitor.JSObject;
import com.getcapacitor.PluginCall;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import kotlin.coroutines.EmptyCoroutineContext;
import kotlinx.coroutines.BuildersKt;

/**
 * Todo el código que toca la librería de Health Connect (F13.2).
 *
 * Vive aparte para que Android 7/8 nunca cargue estas clases: la app tiene
 * minSdk 24 y la librería exige 26, así que el plugin solo delega aquí cuando
 * la versión del sistema lo permite.
 *
 * La API de connect-client es `suspend` (Kotlin). Desde Java se puentea con
 * runBlocking en el hilo de plugins de Capacitor, que no es el hilo principal,
 * así que no bloquea la interfaz.
 */
final class HealthConnectBridge {

    static final Set<String> PERMISOS = Collections.unmodifiableSet(
        new HashSet<>(
            Arrays.asList(
                HealthPermission.WRITE_EXERCISE,
                HealthPermission.WRITE_TOTAL_CALORIES_BURNED
            )
        )
    );

    private HealthConnectBridge() {}

    static boolean disponible(Context context) {
        try {
            return (
                HealthConnectClient.Companion.getSdkStatus(context) ==
                HealthConnectClient.SDK_AVAILABLE
            );
        } catch (Throwable e) {
            return false;
        }
    }

    static ActivityResultContract<Set<String>, Set<String>> contratoPermisos() {
        return PermissionController.createRequestPermissionResultContract();
    }

    static void status(Context context, PluginCall call) {
        JSObject resultado = new JSObject();
        try {
            int estado = HealthConnectClient.Companion.getSdkStatus(context);
            resultado.put("sdkStatus", estado);
            resultado.put("available", estado == HealthConnectClient.SDK_AVAILABLE);

            boolean concedido = false;
            if (estado == HealthConnectClient.SDK_AVAILABLE) {
                HealthConnectClient cliente = HealthConnectClient.Companion.getOrCreate(context);
                Set<String> otorgados = permisosConcedidos(cliente);
                concedido = otorgados != null && otorgados.containsAll(PERMISOS);
            }
            resultado.put("granted", concedido);
        } catch (Throwable e) {
            resultado.put("available", false);
            resultado.put("granted", false);
            resultado.put("sdkStatus", HealthConnectClient.SDK_UNAVAILABLE);
            resultado.put("error", e.getClass().getSimpleName());
        }
        call.resolve(resultado);
    }

    static void saveWorkout(
        Context context,
        PluginCall call,
        String inicioIso,
        String finIso,
        double caloriasKcal,
        int tipoEjercicio,
        String titulo,
        String clientRecordId
    ) {
        try {
            int estado = HealthConnectClient.Companion.getSdkStatus(context);
            if (estado != HealthConnectClient.SDK_AVAILABLE) {
                responder(call, false, "unavailable", null);
                return;
            }

            HealthConnectClient cliente = HealthConnectClient.Companion.getOrCreate(context);
            Set<String> otorgados = permisosConcedidos(cliente);
            if (otorgados == null || !otorgados.containsAll(PERMISOS)) {
                responder(call, false, "permission_denied", null);
                return;
            }

            Instant inicio = Instant.parse(inicioIso);
            Instant fin = Instant.parse(finIso);
            if (!fin.isAfter(inicio)) {
                fin = inicio.plusSeconds(60);
            }

            ZoneId zona = ZoneId.systemDefault();
            ZoneOffset offsetInicio = zona.getRules().getOffset(inicio);
            ZoneOffset offsetFin = zona.getRules().getOffset(fin);

            Metadata metadatosSesion = Metadata.Companion.manualEntry(clientRecordId, 1, null);
            Metadata metadatosCalorias = Metadata.Companion.manualEntry(
                clientRecordId + "-kcal",
                1,
                null
            );

            List<Record> registros = new ArrayList<>();
            registros.add(
                new ExerciseSessionRecord(
                    inicio,
                    offsetInicio,
                    fin,
                    offsetFin,
                    metadatosSesion,
                    tipoEjercicio,
                    titulo
                )
            );
            registros.add(
                new TotalCaloriesBurnedRecord(
                    inicio,
                    offsetInicio,
                    fin,
                    offsetFin,
                    Energy.kilocalories(Math.max(1.0, caloriasKcal)),
                    metadatosCalorias
                )
            );

            InsertRecordsResponse respuesta = BuildersKt.<InsertRecordsResponse>runBlocking(
                EmptyCoroutineContext.INSTANCE,
                (scope, continuacion) -> cliente.insertRecords(registros, continuacion)
            );

            List<String> ids = respuesta != null ? respuesta.getRecordIdsList() : null;
            responder(call, true, null, ids);
        } catch (SecurityException e) {
            responder(call, false, "permission_denied", null);
        } catch (Throwable e) {
            responder(call, false, "error", null);
        }
    }

    private static Set<String> permisosConcedidos(HealthConnectClient cliente)
        throws InterruptedException {
        return BuildersKt.<Set<String>>runBlocking(
            EmptyCoroutineContext.INSTANCE,
            (scope, continuacion) ->
                cliente.getPermissionController().getGrantedPermissions(continuacion)
        );
    }

    private static void responder(
        PluginCall call,
        boolean ok,
        String motivo,
        List<String> ids
    ) {
        JSObject resultado = new JSObject();
        resultado.put("ok", ok);
        if (motivo != null) resultado.put("reason", motivo);
        if (ids != null) {
            com.getcapacitor.JSArray lista = new com.getcapacitor.JSArray();
            for (String id : ids) lista.put(id);
            resultado.put("recordIds", lista);
        }
        call.resolve(resultado);
    }
}
