package com.leunos.ipinfo.web

import android.view.ViewGroup
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.test.core.app.ActivityScenario
import androidx.test.ext.junit.runners.AndroidJUnit4
import com.leunos.ipinfo.TestUtils
import com.leunos.ipinfo.TestUtils.read
import com.leunos.ipinfo.settings.AboutActivity
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith

@RunWith(AndroidJUnit4::class)
class AppMenuInstrumentedTest {
    @Test
    fun onlyACompatibleDocumentReplacesTheNativeFallback() {
        // Use a local HTML document in a native activity, never the deployed site.
        ActivityScenario.launch(AboutActivity::class.java).use { scenario ->
            lateinit var view: WebView
            lateinit var menu: AppMenu
            scenario.onActivity { activity ->
                view = WebView(activity)
                activity.setContentView(view)
                WebViewConfigurator.apply(view, false)
                view.settings.blockNetworkLoads = true
                menu = AppMenu(view) {}
                view.webViewClient = object : WebViewClient() {
                    override fun onPageFinished(view: WebView, url: String?) = menu.committed()
                }
                view.loadDataWithBaseURL(TrustedOrigin.HOME_URL, FIXTURE, "text/html", "utf-8", TrustedOrigin.HOME_URL)
            }
            try {
                assertTrue(TestUtils.waitFor { scenario.read { menu.integrated && !menu.fallback } })
                scenario.onActivity {
                    menu.reset()
                    view.loadDataWithBaseURL(TrustedOrigin.HOME_URL, "<body>Old shell</body>", "text/html", "utf-8", TrustedOrigin.HOME_URL)
                }
                assertTrue(TestUtils.waitFor { scenario.read { !menu.integrated && menu.fallback } })
            } finally {
                scenario.onActivity {
                    menu.reset()
                    (view.parent as? ViewGroup)?.removeView(view)
                    view.destroy()
                }
            }
        }
    }

    private companion object {
        const val FIXTURE = """<body><script>
          window.addEventListener('message', function(event) {
            if (!event.isTrusted || event.source !== null || event.ports.length !== 0) return;
            var data = JSON.parse(event.data);
            if (data.type === 'ipinfo-menu-v1' && data.diagnostics && data.reload && data.settings && data.about) {
              document.body.setAttribute('data-ipinfo-menu','v1');
            }
          });
        </script></body>"""
    }
}
