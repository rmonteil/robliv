package fr.robinmonteil.robliv;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import androidx.core.content.ContextCompat;
import androidx.core.splashscreen.SplashScreen;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // Écran de lancement système (Android 12+, et rétroporté avant).
        SplashScreen.installSplashScreen(this);
        // Plugin local : mise à jour de l'APK depuis l'app.
        registerPlugin(ApkUpdaterPlugin.class);
        super.onCreate(savedInstanceState);
        // Bord à bord : l'app dessine sous les barres système, transparentes.
        EdgeToEdge.enable(this);
        // Fond de la WebView avant le premier affichage : la surface de l'app, claire ou sombre,
        // pour éviter un flash blanc en mode sombre.
        if (getBridge() != null && getBridge().getWebView() != null) {
            getBridge().getWebView().setBackgroundColor(ContextCompat.getColor(this, R.color.app_background));
        }
    }
}
