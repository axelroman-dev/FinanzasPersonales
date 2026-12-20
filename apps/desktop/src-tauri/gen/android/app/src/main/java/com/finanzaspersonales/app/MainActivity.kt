package com.finanzaspersonales.app

import android.graphics.Color
import android.os.Bundle
import android.view.View
import android.webkit.JavascriptInterface
import android.webkit.WebView
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat

class MainActivity : TauriActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    // Arranca oscuro, como el tema por defecto: íconos claros en las barras
    // del sistema. Con tema claro, la página los cambia (ver SystemBars). La
    // página deja su espacio con env(safe-area-inset-*).
    enableEdgeToEdge(
      statusBarStyle = SystemBarStyle.dark(Color.TRANSPARENT),
      navigationBarStyle = SystemBarStyle.dark(Color.TRANSPARENT),
    )
    super.onCreate(savedInstanceState)

    // De borde a borde Android ya no encoge la ventana al abrir el teclado y
    // tapaba los campos y botones de abajo: el contenido deja ese espacio.
    // Los insets siguen hacia el WebView para el safe-area.
    val content = findViewById<View>(android.R.id.content)
    ViewCompat.setOnApplyWindowInsetsListener(content) { view, insets ->
      val ime = insets.getInsets(WindowInsetsCompat.Type.ime())
      view.setPadding(0, 0, 0, ime.bottom)
      insets
    }
  }

  override fun onWebViewCreate(webView: WebView) {
    // window.FinanzasAndroid.setLightBars(bool), desde lib/theme.svelte.ts
    webView.addJavascriptInterface(SystemBars(), "FinanzasAndroid")
  }

  /** Lo único que la página puede pedirle a Android: el color de los íconos de las barras */
  inner class SystemBars {
    @JavascriptInterface
    fun setLightBars(light: Boolean) {
      runOnUiThread {
        val controller = WindowCompat.getInsetsController(window, window.decorView)
        // Fondo claro: íconos oscuros
        controller.isAppearanceLightStatusBars = light
        controller.isAppearanceLightNavigationBars = light
      }
    }
  }
}
