package com.servixam.titanium;

import android.app.Activity;
import android.graphics.Color;
import android.graphics.Typeface;
import android.os.Bundle;
import android.view.Gravity;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

/**
 * Pantalla que Health Connect abre desde el enlace «política de privacidad»
 * (F13.2).
 *
 * Android 14+ exige que la app declare un componente que explique para qué usa
 * los permisos de salud; sin él, el sistema ni siquiera muestra el diálogo de
 * concesión y en Android 16 llega a revocar los permisos. Esta pantalla cuenta
 * en claro qué se escribe y qué no.
 */
public class HealthPermissionsActivity extends Activity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        float densidad = getResources().getDisplayMetrics().density;
        int margen = (int) (24 * densidad);

        ScrollView scroll = new ScrollView(this);
        scroll.setBackgroundColor(Color.parseColor("#0B0F1A"));
        scroll.setFillViewport(true);

        LinearLayout raiz = new LinearLayout(this);
        raiz.setOrientation(LinearLayout.VERTICAL);
        raiz.setGravity(Gravity.CENTER_HORIZONTAL);
        raiz.setPadding(margen, margen * 2, margen, margen * 2);
        scroll.addView(
            raiz,
            new ScrollView.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
            )
        );

        TextView titulo = new TextView(this);
        titulo.setText("FORTIXAM y tus datos de salud");
        titulo.setTextColor(Color.parseColor("#CCFF00"));
        titulo.setTextSize(24);
        titulo.setTypeface(Typeface.DEFAULT_BOLD);
        titulo.setGravity(Gravity.CENTER_HORIZONTAL);
        raiz.addView(titulo);

        TextView cuerpo = new TextView(this);
        cuerpo.setText(
            "FORTIXAM solo escribe en Health Connect los entrenamientos que terminas:\n\n" +
            "• Tipo de ejercicio y título de la rutina\n" +
            "• Hora de inicio y de fin\n" +
            "• Calorías estimadas a partir de tu último peso registrado\n\n" +
            "No lee datos de salud, no accede a tu historial y no envía nada a internet. " +
            "Todo se queda en el almacenamiento de Health Connect de este móvil.\n\n" +
            "El envío está apagado hasta que lo enciendas en Ajustes → Salud. Puedes " +
            "cambiarlo cuando quieras y borrar los datos desde Health Connect → " +
            "Permisos de apps → FORTIXAM."
        );
        cuerpo.setTextColor(Color.parseColor("#E2E8F0"));
        cuerpo.setTextSize(16);
        cuerpo.setLineSpacing(0, 1.35f);
        LinearLayout.LayoutParams paramsCuerpo = new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.WRAP_CONTENT
        );
        paramsCuerpo.topMargin = margen;
        raiz.addView(cuerpo, paramsCuerpo);

        Button cerrar = new Button(this);
        cerrar.setText("Cerrar");
        cerrar.setAllCaps(false);
        cerrar.setTextColor(Color.parseColor("#0B0F1A"));
        cerrar.setBackgroundColor(Color.parseColor("#CCFF00"));
        cerrar.setOnClickListener(v -> finish());
        LinearLayout.LayoutParams paramsBoton = new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            (int) (52 * densidad)
        );
        paramsBoton.topMargin = margen;
        raiz.addView(cerrar, paramsBoton);

        setContentView(scroll);
    }
}
