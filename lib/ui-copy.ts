import type { Locale } from "@/lib/locale-config";

export type UiCopy = {
  pingDatabaseGeneric: string;
  pingCustomPort: string;
  dnsTypeAll: string;
  dnsErrorTimeout: string;
  dnsErrorTemporary: string;
  dnsErrorUnknown: string;
  pingResultUnknown: string;
  cdnReasonMatchedSignals: string;
  cdnReasonGoogleFingerprint: string;
  cdnReasonMicrosoftFingerprint: string;
  cdnReasonGenericProxyHeaders: string;
  cdnReasonUnreachable: string;
  cdnReasonNoKnownSignature: string;
  cdnProviderUnknownProxy: string;
  cdnSignalHeader: string;
  cdnSignalHeaderValue: string;
  cdnSignalDns: string;
  reputationDetailRiot: string;
  reputationDetailThreatType: string;
  reputationDetailC2Status: string;
  reputationDetailNetwork: string;
  reputationDetailService: string;
  asnPolicyRequired: string;
  asnPolicyNotRequired: string;
  asnWarningUnknown: string;
  emailAt: string;
  emailDot: string;
  localeCookieNotice: string;
  localeStorageNotice: string;
  languageSelectorLabel: string;
  languageSearchPlaceholder: string;
  languageNoMatch: string;
  structuredDataCategory: string;
  structuredDataOperatingSystem: string;
  structuredDataBrowserRequirements: string;
};

export const uiCopy: Record<Locale, UiCopy> = {
  en: {
    pingDatabaseGeneric: "Generic TCP database",
    pingCustomPort: "Custom port",
    dnsTypeAll: "All",
    dnsErrorTimeout: "The DNS query timed out.",
    dnsErrorTemporary: "The DNS resolver returned a temporary failure.",
    dnsErrorUnknown: "The DNS lookup failed.",
    pingResultUnknown: "The check returned an unknown result.",
    cdnReasonMatchedSignals: "Matched CDN signals.",
    cdnReasonGoogleFingerprint: "Google frontend server fingerprint detected.",
    cdnReasonMicrosoftFingerprint: "Microsoft server fingerprint detected.",
    cdnReasonGenericProxyHeaders:
      "Caching or proxy headers were found, but no provider-specific signature matched.",
    cdnReasonUnreachable: "The target could not be reached from the server.",
    cdnReasonNoKnownSignature: "No known CDN signature was detected.",
    cdnProviderUnknownProxy: "Unknown CDN / reverse proxy",
    cdnSignalHeader: "header",
    cdnSignalHeaderValue: "header value",
    cdnSignalDns: "DNS",
    reputationDetailRiot: "RIOT",
    reputationDetailThreatType: "IOC type",
    reputationDetailC2Status: "C2 status",
    reputationDetailNetwork: "Network",
    reputationDetailService: "Service",
    asnPolicyRequired: "Required",
    asnPolicyNotRequired: "Not required",
    asnWarningUnknown: "The data provider returned an additional warning.",
    emailAt: "[at]",
    emailDot: "[dot]",
    localeCookieNotice:
      "A functional cookie stores your language choice. It is not used for tracking or advertising.",
    localeStorageNotice:
      "Your language choice is also stored in this browser's local storage and applied when the page renders. It is not used for tracking or advertising.",
    languageSelectorLabel: "Select language",
    languageSearchPlaceholder: "Search languages",
    languageNoMatch: "No language matches your search.",
    structuredDataCategory: "Internet and network information tool",
    structuredDataOperatingSystem: "Any system with a modern web browser",
    structuredDataBrowserRequirements:
      "Requires JavaScript for interactive lookups",
  },
  de: {
    pingDatabaseGeneric: "Allgemeine TCP-Datenbank",
    pingCustomPort: "Manueller Port",
    dnsTypeAll: "Alle",
    dnsErrorTimeout: "Die DNS-Abfrage hat zu lange gedauert.",
    dnsErrorTemporary: "Der DNS-Resolver hat einen temporären Fehler gemeldet.",
    dnsErrorUnknown: "Die DNS-Abfrage ist fehlgeschlagen.",
    pingResultUnknown: "Die Prüfung hat ein unbekanntes Ergebnis geliefert.",
    cdnReasonMatchedSignals: "CDN-Signale erkannt.",
    cdnReasonGoogleFingerprint: "Google-Frontend-Server-Fingerabdruck erkannt.",
    cdnReasonMicrosoftFingerprint: "Microsoft-Server-Fingerabdruck erkannt.",
    cdnReasonGenericProxyHeaders:
      "Cache- oder Proxy-Header gefunden, aber keine anbieterspezifische Signatur.",
    cdnReasonUnreachable: "Das Ziel konnte vom Server nicht erreicht werden.",
    cdnReasonNoKnownSignature: "Keine bekannte CDN-Signatur erkannt.",
    cdnProviderUnknownProxy: "Unbekanntes CDN / Reverse Proxy",
    cdnSignalHeader: "Header",
    cdnSignalHeaderValue: "Headerwert",
    cdnSignalDns: "DNS",
    reputationDetailRiot: "RIOT",
    reputationDetailThreatType: "IOC-Typ",
    reputationDetailC2Status: "C2-Status",
    reputationDetailNetwork: "Netzwerk",
    reputationDetailService: "Dienst",
    asnPolicyRequired: "Erforderlich",
    asnPolicyNotRequired: "Nicht erforderlich",
    asnWarningUnknown:
      "Der Datenanbieter hat eine zusätzliche Warnung zurückgegeben.",
    emailAt: "[at]",
    emailDot: "[dot]",
    localeCookieNotice:
      "Ein funktionales Cookie speichert Ihre Sprachauswahl. Es wird weder für Tracking noch für Werbung verwendet.",
    localeStorageNotice:
      "Ihre Sprachauswahl wird außerdem im lokalen Speicher dieses Browsers abgelegt und beim Aufbau der Seite angewendet. Sie wird nicht für Tracking oder Werbung verwendet.",
    languageSelectorLabel: "Sprache auswählen",
    languageSearchPlaceholder: "Sprachen suchen",
    languageNoMatch: "Keine Sprache passt zur Suche.",
    structuredDataCategory: "Werkzeug für Internet- und Netzwerkinformationen",
    structuredDataOperatingSystem: "Jedes System mit einem modernen Webbrowser",
    structuredDataBrowserRequirements:
      "Für interaktive Abfragen ist JavaScript erforderlich",
  },
  es: {
    pingDatabaseGeneric: "Base de datos TCP genérica",
    pingCustomPort: "Puerto personalizado",
    dnsTypeAll: "Todos",
    dnsErrorTimeout: "La consulta DNS ha agotado el tiempo de espera.",
    dnsErrorTemporary: "El resolvedor DNS devolvió un error temporal.",
    dnsErrorUnknown: "La búsqueda DNS falló.",
    pingResultUnknown: "La comprobación devolvió un resultado desconocido.",
    cdnReasonMatchedSignals: "Se detectaron señales de CDN.",
    cdnReasonGoogleFingerprint:
      "Se detectó la huella del servidor frontend de Google.",
    cdnReasonMicrosoftFingerprint:
      "Se detectó la huella del servidor de Microsoft.",
    cdnReasonGenericProxyHeaders:
      "Se encontraron cabeceras de caché o proxy, pero no coincidió ninguna firma específica de proveedor.",
    cdnReasonUnreachable: "No se pudo alcanzar el destino desde el servidor.",
    cdnReasonNoKnownSignature: "No se detectó ninguna firma conocida de CDN.",
    cdnProviderUnknownProxy: "CDN / proxy inverso desconocido",
    cdnSignalHeader: "cabecera",
    cdnSignalHeaderValue: "valor de la cabecera",
    cdnSignalDns: "DNS",
    reputationDetailRiot: "RIOT",
    reputationDetailThreatType: "Tipo de IOC",
    reputationDetailC2Status: "Estado de C2",
    reputationDetailNetwork: "Red",
    reputationDetailService: "Servicio",
    asnPolicyRequired: "Obligatorio",
    asnPolicyNotRequired: "No obligatorio",
    asnWarningUnknown:
      "El proveedor de datos devolvió una advertencia adicional.",
    emailAt: "[at]",
    emailDot: "[dot]",
    localeCookieNotice:
      "Una cookie funcional almacena tu elección de idioma. No se utiliza para el seguimiento ni para la publicidad.",
    localeStorageNotice:
      "Tu elección de idioma también se guarda en el almacenamiento local de este navegador y se aplica al mostrar la página. No se usa para el seguimiento ni para la publicidad.",
    languageSelectorLabel: "Seleccionar idioma",
    languageSearchPlaceholder: "Buscar idiomas",
    languageNoMatch: "Ningún idioma coincide con la búsqueda.",
    structuredDataCategory: "Herramienta de información de Internet y redes",
    structuredDataOperatingSystem:
      "Cualquier sistema con un navegador web moderno",
    structuredDataBrowserRequirements:
      "Requiere JavaScript para consultas interactivas",
  },
  fr: {
    pingDatabaseGeneric: "Base de données TCP générique",
    pingCustomPort: "Port personnalisé",
    dnsTypeAll: "Tous",
    dnsErrorTimeout: "La requête DNS a expiré.",
    dnsErrorTemporary: "Le résolveur DNS a renvoyé une erreur temporaire.",
    dnsErrorUnknown: "La résolution DNS a échoué.",
    pingResultUnknown: "Le test a renvoyé un résultat inconnu.",
    cdnReasonMatchedSignals: "Signaux CDN détectés.",
    cdnReasonGoogleFingerprint:
      "Empreinte du serveur frontend de Google détectée.",
    cdnReasonMicrosoftFingerprint: "Empreinte du serveur Microsoft détectée.",
    cdnReasonGenericProxyHeaders:
      "Des en-têtes de cache ou de proxy ont été trouvés, mais aucune signature spécifique à un fournisseur n’a correspondu.",
    cdnReasonUnreachable:
      "La cible n’a pas pu être atteinte depuis le serveur.",
    cdnReasonNoKnownSignature: "Aucune signature CDN connue n’a été détectée.",
    cdnProviderUnknownProxy: "CDN / proxy inverse inconnu",
    cdnSignalHeader: "en-tête",
    cdnSignalHeaderValue: "valeur de l’en-tête",
    cdnSignalDns: "DNS",
    reputationDetailRiot: "RIOT",
    reputationDetailThreatType: "Type d’IOC",
    reputationDetailC2Status: "État C2",
    reputationDetailNetwork: "Réseau",
    reputationDetailService: "Service",
    asnPolicyRequired: "Obligatoire",
    asnPolicyNotRequired: "Non obligatoire",
    asnWarningUnknown:
      "Le fournisseur de données a renvoyé un avertissement supplémentaire.",
    emailAt: "[at]",
    emailDot: "[dot]",
    localeCookieNotice:
      "Un cookie fonctionnel enregistre votre choix de langue. Il n’est pas utilisé pour le suivi ni pour la publicité.",
    localeStorageNotice:
      "Votre choix de langue est également enregistré dans le stockage local de ce navigateur et appliqué lors de l’affichage de la page. Il n’est utilisé ni pour le suivi ni pour la publicité.",
    languageSelectorLabel: "Sélectionner la langue",
    languageSearchPlaceholder: "Rechercher une langue",
    languageNoMatch: "Aucune langue ne correspond à la recherche.",
    structuredDataCategory: "Outil d’information sur Internet et les réseaux",
    structuredDataOperatingSystem:
      "Tout système équipé d’un navigateur web moderne",
    structuredDataBrowserRequirements:
      "Nécessite JavaScript pour les recherches interactives",
  },
  it: {
    pingDatabaseGeneric: "Database TCP generico",
    pingCustomPort: "Porta personalizzata",
    dnsTypeAll: "Tutti",
    dnsErrorTimeout: "La query DNS è scaduta.",
    dnsErrorTemporary: "Il resolver DNS ha restituito un errore temporaneo.",
    dnsErrorUnknown: "La ricerca DNS non è riuscita.",
    pingResultUnknown: "Il controllo ha restituito un risultato sconosciuto.",
    cdnReasonMatchedSignals: "Rilevati segnali CDN.",
    cdnReasonGoogleFingerprint:
      "Rilevata l’impronta del server frontend di Google.",
    cdnReasonMicrosoftFingerprint: "Rilevata l’impronta del server Microsoft.",
    cdnReasonGenericProxyHeaders:
      "Sono stati trovati header di cache o proxy, ma nessuna firma specifica del provider corrisponde.",
    cdnReasonUnreachable:
      "Non è stato possibile raggiungere la destinazione dal server.",
    cdnReasonNoKnownSignature: "Non è stata rilevata alcuna firma CDN nota.",
    cdnProviderUnknownProxy: "CDN / reverse proxy sconosciuto",
    cdnSignalHeader: "header",
    cdnSignalHeaderValue: "valore dell’header",
    cdnSignalDns: "DNS",
    reputationDetailRiot: "RIOT",
    reputationDetailThreatType: "Tipo di IOC",
    reputationDetailC2Status: "Stato C2",
    reputationDetailNetwork: "Rete",
    reputationDetailService: "Servizio",
    asnPolicyRequired: "Obbligatorio",
    asnPolicyNotRequired: "Non obbligatorio",
    asnWarningUnknown:
      "Il provider dei dati ha restituito un avviso aggiuntivo.",
    emailAt: "[at]",
    emailDot: "[dot]",
    localeCookieNotice:
      "Un cookie funzionale memorizza la scelta della lingua. Non viene utilizzato per il tracciamento o la pubblicità.",
    localeStorageNotice:
      "La scelta della lingua viene memorizzata anche nell’archiviazione locale di questo browser e applicata al rendering della pagina. Non viene utilizzata per il tracciamento o la pubblicità.",
    languageSelectorLabel: "Seleziona la lingua",
    languageSearchPlaceholder: "Cerca lingue",
    languageNoMatch: "Nessuna lingua corrisponde alla ricerca.",
    structuredDataCategory: "Strumento di informazioni su Internet e rete",
    structuredDataOperatingSystem:
      "Qualsiasi sistema con un browser web moderno",
    structuredDataBrowserRequirements:
      "Richiede JavaScript per le ricerche interattive",
  },
  nl: {
    pingDatabaseGeneric: "Generieke TCP-database",
    pingCustomPort: "Aangepaste poort",
    dnsTypeAll: "Alle",
    dnsErrorTimeout: "De DNS-query is verlopen.",
    dnsErrorTemporary: "De DNS-resolver gaf een tijdelijke fout terug.",
    dnsErrorUnknown: "De DNS-lookup is mislukt.",
    pingResultUnknown: "De controle gaf een onbekend resultaat.",
    cdnReasonMatchedSignals: "CDN-signalen gedetecteerd.",
    cdnReasonGoogleFingerprint:
      "Vingerafdruk van Google-frontendserver gedetecteerd.",
    cdnReasonMicrosoftFingerprint:
      "Vingerafdruk van Microsoft-server gedetecteerd.",
    cdnReasonGenericProxyHeaders:
      "Cache- of proxyheaders gevonden, maar er paste geen providerspecifieke handtekening.",
    cdnReasonUnreachable: "Het doel kon vanaf de server niet worden bereikt.",
    cdnReasonNoKnownSignature:
      "Er is geen bekende CDN-handtekening gedetecteerd.",
    cdnProviderUnknownProxy: "Onbekende CDN / reverse proxy",
    cdnSignalHeader: "header",
    cdnSignalHeaderValue: "headervalue",
    cdnSignalDns: "DNS",
    reputationDetailRiot: "RIOT",
    reputationDetailThreatType: "IOC-type",
    reputationDetailC2Status: "C2-status",
    reputationDetailNetwork: "Netwerk",
    reputationDetailService: "Dienst",
    asnPolicyRequired: "Verplicht",
    asnPolicyNotRequired: "Niet verplicht",
    asnWarningUnknown: "De gegevensprovider gaf een extra waarschuwing.",
    emailAt: "[at]",
    emailDot: "[dot]",
    localeCookieNotice:
      "Een functionele cookie slaat uw taalkeuze op. Deze wordt niet gebruikt voor tracking of reclame.",
    localeStorageNotice:
      "Uw taalkeuze wordt ook opgeslagen in de lokale opslag van deze browser en toegepast wanneer de pagina wordt opgebouwd. Deze wordt niet gebruikt voor tracking of reclame.",
    languageSelectorLabel: "Taal selecteren",
    languageSearchPlaceholder: "Talen zoeken",
    languageNoMatch: "Geen taal gevonden voor deze zoekopdracht.",
    structuredDataCategory: "Tool voor internet- en netwerkinformatie",
    structuredDataOperatingSystem: "Elk systeem met een moderne webbrowser",
    structuredDataBrowserRequirements:
      "Vereist JavaScript voor interactieve zoekopdrachten",
  },
  pl: {
    pingDatabaseGeneric: "Ogólna baza danych TCP",
    pingCustomPort: "Port niestandardowy",
    dnsTypeAll: "Wszystkie",
    dnsErrorTimeout: "Zapytanie DNS upłynęło.",
    dnsErrorTemporary: "Resolver DNS zwrócił tymczasowy błąd.",
    dnsErrorUnknown: "Wyszukiwanie DNS nie powiodło się.",
    pingResultUnknown: "Test zwrócił nieznany wynik.",
    cdnReasonMatchedSignals: "Wykryto sygnały CDN.",
    cdnReasonGoogleFingerprint: "Wykryto odcisk serwera frontendowego Google.",
    cdnReasonMicrosoftFingerprint: "Wykryto odcisk serwera Microsoft.",
    cdnReasonGenericProxyHeaders:
      "Znaleziono nagłówki pamięci podręcznej lub proxy, ale żadna sygnatura konkretnego dostawcy nie pasowała.",
    cdnReasonUnreachable: "Nie udało się osiągnąć celu z serwera.",
    cdnReasonNoKnownSignature: "Nie wykryto znanej sygnatury CDN.",
    cdnProviderUnknownProxy: "Nieznany CDN / reverse proxy",
    cdnSignalHeader: "nagłówek",
    cdnSignalHeaderValue: "wartość nagłówka",
    cdnSignalDns: "DNS",
    reputationDetailRiot: "RIOT",
    reputationDetailThreatType: "Typ IOC",
    reputationDetailC2Status: "Status C2",
    reputationDetailNetwork: "Sieć",
    reputationDetailService: "Usługa",
    asnPolicyRequired: "Wymagane",
    asnPolicyNotRequired: "Nie wymagane",
    asnWarningUnknown: "Dostawca danych zwrócił dodatkowe ostrzeżenie.",
    emailAt: "[at]",
    emailDot: "[dot]",
    localeCookieNotice:
      "Funkcjonalny plik cookie przechowuje wybrany język. Nie jest używany do śledzenia ani reklam.",
    localeStorageNotice:
      "Wybrany język jest przechowywany także w lokalnej pamięci tej przeglądarki i stosowany podczas wyświetlania strony. Nie jest używany do śledzenia ani reklam.",
    languageSelectorLabel: "Wybierz język",
    languageSearchPlaceholder: "Szukaj języka",
    languageNoMatch: "Żaden język nie pasuje do wyszukiwania.",
    structuredDataCategory: "Narzędzie do informacji o Internecie i sieciach",
    structuredDataOperatingSystem:
      "Dowolny system z nowoczesną przeglądarką internetową",
    structuredDataBrowserRequirements:
      "Wymaga JavaScript do interaktywnych wyszukiwań",
  },
  "pt-BR": {
    pingDatabaseGeneric: "Banco de dados TCP genérico",
    pingCustomPort: "Porta personalizada",
    dnsTypeAll: "Todos",
    dnsErrorTimeout: "A consulta DNS expirou.",
    dnsErrorTemporary: "O resolvedor DNS retornou uma falha temporária.",
    dnsErrorUnknown: "A consulta DNS falhou.",
    pingResultUnknown: "A verificação retornou um resultado desconhecido.",
    cdnReasonMatchedSignals: "Sinais de CDN detectados.",
    cdnReasonGoogleFingerprint:
      "Impressão digital do servidor frontend do Google detectada.",
    cdnReasonMicrosoftFingerprint:
      "Impressão digital do servidor Microsoft detectada.",
    cdnReasonGenericProxyHeaders:
      "Cabeçalhos de cache ou proxy foram encontrados, mas nenhuma assinatura específica de fornecedor correspondeu.",
    cdnReasonUnreachable:
      "Não foi possível alcançar o alvo a partir do servidor.",
    cdnReasonNoKnownSignature:
      "Nenhuma assinatura CDN conhecida foi detectada.",
    cdnProviderUnknownProxy: "CDN / proxy reverso desconhecido",
    cdnSignalHeader: "cabeçalho",
    cdnSignalHeaderValue: "valor do cabeçalho",
    cdnSignalDns: "DNS",
    reputationDetailRiot: "RIOT",
    reputationDetailThreatType: "Tipo de IOC",
    reputationDetailC2Status: "Status do C2",
    reputationDetailNetwork: "Rede",
    reputationDetailService: "Serviço",
    asnPolicyRequired: "Obrigatório",
    asnPolicyNotRequired: "Não obrigatório",
    asnWarningUnknown: "O provedor de dados retornou um aviso adicional.",
    emailAt: "[at]",
    emailDot: "[dot]",
    localeCookieNotice:
      "Um cookie funcional armazena sua escolha de idioma. Ele não é usado para rastreamento nem publicidade.",
    localeStorageNotice:
      "Sua escolha de idioma também é armazenada no armazenamento local deste navegador e aplicada ao renderizar a página. Ela não é usada para rastreamento nem publicidade.",
    languageSelectorLabel: "Selecionar idioma",
    languageSearchPlaceholder: "Pesquisar idiomas",
    languageNoMatch: "Nenhum idioma corresponde à busca.",
    structuredDataCategory: "Ferramenta de informações sobre Internet e redes",
    structuredDataOperatingSystem:
      "Qualquer sistema com um navegador web moderno",
    structuredDataBrowserRequirements:
      "Requer JavaScript para consultas interativas",
  },
  "pt-PT": {
    pingDatabaseGeneric: "Base de dados TCP genérica",
    pingCustomPort: "Porta personalizada",
    dnsTypeAll: "Todos",
    dnsErrorTimeout: "A consulta DNS expirou.",
    dnsErrorTemporary: "O resolvedor DNS devolveu uma falha temporária.",
    dnsErrorUnknown: "A pesquisa DNS falhou.",
    pingResultUnknown: "O teste devolveu um resultado desconhecido.",
    cdnReasonMatchedSignals: "Foram detetados sinais de CDN.",
    cdnReasonGoogleFingerprint:
      "Impressão digital do servidor frontend do Google detetada.",
    cdnReasonMicrosoftFingerprint:
      "Impressão digital do servidor Microsoft detetada.",
    cdnReasonGenericProxyHeaders:
      "Foram encontrados cabeçalhos de cache ou proxy, mas nenhuma assinatura específica de fornecedor correspondeu.",
    cdnReasonUnreachable:
      "Não foi possível alcançar o alvo a partir do servidor.",
    cdnReasonNoKnownSignature:
      "Não foi detetada nenhuma assinatura CDN conhecida.",
    cdnProviderUnknownProxy: "CDN / proxy inverso desconhecido",
    cdnSignalHeader: "cabeçalho",
    cdnSignalHeaderValue: "valor do cabeçalho",
    cdnSignalDns: "DNS",
    reputationDetailRiot: "RIOT",
    reputationDetailThreatType: "Tipo de IOC",
    reputationDetailC2Status: "Estado do C2",
    reputationDetailNetwork: "Rede",
    reputationDetailService: "Serviço",
    asnPolicyRequired: "Obrigatório",
    asnPolicyNotRequired: "Não obrigatório",
    asnWarningUnknown: "O fornecedor de dados devolveu um aviso adicional.",
    emailAt: "[at]",
    emailDot: "[dot]",
    localeCookieNotice:
      "Um cookie funcional guarda a sua escolha de idioma. Não é utilizado para rastreio nem publicidade.",
    localeStorageNotice:
      "A sua escolha de idioma também é guardada no armazenamento local deste navegador e aplicada ao renderizar a página. Não é utilizada para rastreio nem publicidade.",
    languageSelectorLabel: "Selecionar idioma",
    languageSearchPlaceholder: "Procurar idioma",
    languageNoMatch: "Nenhum idioma corresponde à pesquisa.",
    structuredDataCategory: "Ferramenta de informações sobre Internet e redes",
    structuredDataOperatingSystem:
      "Qualquer sistema com um navegador web moderno",
    structuredDataBrowserRequirements:
      "Requer JavaScript para consultas interativas",
  },
  ja: {
    pingDatabaseGeneric: "汎用TCPデータベース",
    pingCustomPort: "カスタムポート",
    dnsTypeAll: "すべて",
    dnsErrorTimeout: "DNSクエリがタイムアウトしました。",
    dnsErrorTemporary: "DNSリゾルバーが一時的なエラーを返しました。",
    dnsErrorUnknown: "DNS検索に失敗しました。",
    pingResultUnknown: "チェック結果が不明でした。",
    cdnReasonMatchedSignals: "CDNシグナルを検出しました。",
    cdnReasonGoogleFingerprint:
      "Googleフロントエンドサーバーのフィンガープリントを検出しました。",
    cdnReasonMicrosoftFingerprint:
      "Microsoftサーバーのフィンガープリントを検出しました。",
    cdnReasonGenericProxyHeaders:
      "キャッシュまたはプロキシヘッダーが見つかりましたが、プロバイダー固有のシグネチャは一致しませんでした。",
    cdnReasonUnreachable: "サーバーから対象へ到達できませんでした。",
    cdnReasonNoKnownSignature: "既知のCDNシグネチャは検出されませんでした。",
    cdnProviderUnknownProxy: "不明なCDN / リバースプロキシ",
    cdnSignalHeader: "ヘッダー",
    cdnSignalHeaderValue: "ヘッダー値",
    cdnSignalDns: "DNS",
    reputationDetailRiot: "RIOT",
    reputationDetailThreatType: "IOCの種類",
    reputationDetailC2Status: "C2ステータス",
    reputationDetailNetwork: "ネットワーク",
    reputationDetailService: "サービス",
    asnPolicyRequired: "必須",
    asnPolicyNotRequired: "必須ではない",
    asnWarningUnknown: "データプロバイダーから追加の警告が返されました。",
    emailAt: "[at]",
    emailDot: "[dot]",
    localeCookieNotice:
      "機能的なCookieは、選択した言語を保存します。トラッキングや広告には使用されません。",
    localeStorageNotice:
      "言語の選択はこのブラウザーのローカルストレージにも保存され、ページ表示時に適用されます。トラッキングや広告には使用されません。",
    languageSelectorLabel: "言語を選択",
    languageSearchPlaceholder: "言語を検索",
    languageNoMatch: "検索条件に一致する言語はありません。",
    structuredDataCategory: "インターネットとネットワークの情報ツール",
    structuredDataOperatingSystem:
      "最新のウェブブラウザーを備えたすべてのシステム",
    structuredDataBrowserRequirements:
      "インタラクティブな検索にはJavaScriptが必要です",
  },
  ko: {
    pingDatabaseGeneric: "범용 TCP 데이터베이스",
    pingCustomPort: "사용자 지정 포트",
    dnsTypeAll: "모두",
    dnsErrorTimeout: "DNS 쿼리 시간이 초과되었습니다.",
    dnsErrorTemporary: "DNS 리졸버가 일시적인 오류를 반환했습니다.",
    dnsErrorUnknown: "DNS 조회에 실패했습니다.",
    pingResultUnknown: "검사 결과를 알 수 없습니다.",
    cdnReasonMatchedSignals: "CDN 신호가 감지되었습니다.",
    cdnReasonGoogleFingerprint:
      "Google 프런트엔드 서버의 핑거프린트가 감지되었습니다.",
    cdnReasonMicrosoftFingerprint:
      "Microsoft 서버의 핑거프린트가 감지되었습니다.",
    cdnReasonGenericProxyHeaders:
      "캐시 또는 프록시 헤더가 발견되었지만 공급업체 고유 시그니처는 일치하지 않았습니다.",
    cdnReasonUnreachable: "서버에서 대상에 도달할 수 없습니다.",
    cdnReasonNoKnownSignature: "알려진 CDN 시그니처가 감지되지 않았습니다.",
    cdnProviderUnknownProxy: "알 수 없는 CDN / 리버스 프록시",
    cdnSignalHeader: "헤더",
    cdnSignalHeaderValue: "헤더 값",
    cdnSignalDns: "DNS",
    reputationDetailRiot: "RIOT",
    reputationDetailThreatType: "IOC 유형",
    reputationDetailC2Status: "C2 상태",
    reputationDetailNetwork: "네트워크",
    reputationDetailService: "서비스",
    asnPolicyRequired: "필수",
    asnPolicyNotRequired: "필수 아님",
    asnWarningUnknown: "데이터 제공업체가 추가 경고를 반환했습니다.",
    emailAt: "[at]",
    emailDot: "[dot]",
    localeCookieNotice:
      "기능성 쿠키는 선택한 언어를 저장합니다. 추적이나 광고에 사용되지 않습니다.",
    localeStorageNotice:
      "선택한 언어는 이 브라우저의 로컬 스토리지에도 저장되어 페이지가 표시될 때 적용됩니다. 추적이나 광고에 사용되지 않습니다.",
    languageSelectorLabel: "언어 선택",
    languageSearchPlaceholder: "언어 검색",
    languageNoMatch: "검색과 일치하는 언어가 없습니다.",
    structuredDataCategory: "인터넷 및 네트워크 정보 도구",
    structuredDataOperatingSystem: "최신 웹 브라우저가 있는 모든 시스템",
    structuredDataBrowserRequirements:
      "대화형 조회에는 JavaScript가 필요합니다",
  },
  ru: {
    pingDatabaseGeneric: "Универсальная база данных TCP",
    pingCustomPort: "Пользовательский порт",
    dnsTypeAll: "Все",
    dnsErrorTimeout: "Истекло время ожидания DNS-запроса.",
    dnsErrorTemporary: "DNS-резолвер вернул временную ошибку.",
    dnsErrorUnknown: "Не удалось выполнить поиск DNS.",
    pingResultUnknown: "Проверка вернула неизвестный результат.",
    cdnReasonMatchedSignals: "Обнаружены сигналы CDN.",
    cdnReasonGoogleFingerprint: "Обнаружен отпечаток сервера frontend Google.",
    cdnReasonMicrosoftFingerprint: "Обнаружен отпечаток сервера Microsoft.",
    cdnReasonGenericProxyHeaders:
      "Найдены заголовки кэша или прокси, но ни одна сигнатура конкретного провайдера не совпала.",
    cdnReasonUnreachable: "С сервера не удалось связаться с целью.",
    cdnReasonNoKnownSignature: "Известная сигнатура CDN не обнаружена.",
    cdnProviderUnknownProxy: "Неизвестный CDN / обратный прокси",
    cdnSignalHeader: "заголовок",
    cdnSignalHeaderValue: "значение заголовка",
    cdnSignalDns: "DNS",
    reputationDetailRiot: "RIOT",
    reputationDetailThreatType: "Тип IOC",
    reputationDetailC2Status: "Статус C2",
    reputationDetailNetwork: "Сеть",
    reputationDetailService: "Сервис",
    asnPolicyRequired: "Требуется",
    asnPolicyNotRequired: "Не требуется",
    asnWarningUnknown: "Поставщик данных вернул дополнительное предупреждение.",
    emailAt: "[at]",
    emailDot: "[dot]",
    localeCookieNotice:
      "Функциональный файл cookie хранит выбранный вами язык. Он не используется для отслеживания или рекламы.",
    localeStorageNotice:
      "Выбранный язык также хранится в локальном хранилище этого браузера и применяется при отображении страницы. Он не используется для отслеживания или рекламы.",
    languageSelectorLabel: "Выбрать язык",
    languageSearchPlaceholder: "Поиск языка",
    languageNoMatch: "Нет языков, соответствующих запросу.",
    structuredDataCategory:
      "Инструмент для получения информации об Интернете и сетях",
    structuredDataOperatingSystem: "Любая система с современным веб-браузером",
    structuredDataBrowserRequirements:
      "Для интерактивных запросов требуется JavaScript",
  },
  uk: {
    pingDatabaseGeneric: "Загальна база даних TCP",
    pingCustomPort: "Користувацький порт",
    dnsTypeAll: "Усі",
    dnsErrorTimeout: "Час очікування DNS-запиту минув.",
    dnsErrorTemporary: "DNS-резолвер повернув тимчасову помилку.",
    dnsErrorUnknown: "Пошук DNS не вдався.",
    pingResultUnknown: "Перевірка повернула невідомий результат.",
    cdnReasonMatchedSignals: "Виявлено сигнали CDN.",
    cdnReasonGoogleFingerprint: "Виявлено відбиток сервера frontend Google.",
    cdnReasonMicrosoftFingerprint: "Виявлено відбиток сервера Microsoft.",
    cdnReasonGenericProxyHeaders:
      "Знайдено заголовки кешу або проксі, але жоден підпис конкретного провайдера не збігся.",
    cdnReasonUnreachable: "З сервера не вдалося зв’язатися з ціллю.",
    cdnReasonNoKnownSignature: "Відомий підпис CDN не виявлено.",
    cdnProviderUnknownProxy: "Невідомий CDN / зворотний проксі",
    cdnSignalHeader: "заголовок",
    cdnSignalHeaderValue: "значення заголовка",
    cdnSignalDns: "DNS",
    reputationDetailRiot: "RIOT",
    reputationDetailThreatType: "Тип IOC",
    reputationDetailC2Status: "Статус C2",
    reputationDetailNetwork: "Мережа",
    reputationDetailService: "Служба",
    asnPolicyRequired: "Потрібна",
    asnPolicyNotRequired: "Не потрібна",
    asnWarningUnknown: "Постачальник даних повернув додаткове попередження.",
    emailAt: "[at]",
    emailDot: "[dot]",
    localeCookieNotice:
      "Функціональний файл cookie зберігає вибрану вами мову. Він не використовується для відстеження чи реклами.",
    localeStorageNotice:
      "Вибрана мова також зберігається в локальному сховищі цього браузера та застосовується під час відображення сторінки. Вона не використовується для відстеження чи реклами.",
    languageSelectorLabel: "Вибрати мову",
    languageSearchPlaceholder: "Пошук мови",
    languageNoMatch: "Немає мов, що відповідають запиту.",
    structuredDataCategory:
      "Інструмент для отримання інформації про Інтернет і мережі",
    structuredDataOperatingSystem: "Будь-яка система із сучасним веббраузером",
    structuredDataBrowserRequirements:
      "Для інтерактивних запитів потрібен JavaScript",
  },
  "zh-CN": {
    pingDatabaseGeneric: "通用 TCP 数据库",
    pingCustomPort: "自定义端口",
    dnsTypeAll: "全部",
    dnsErrorTimeout: "DNS 查询超时。",
    dnsErrorTemporary: "DNS 解析器返回了临时错误。",
    dnsErrorUnknown: "DNS 查找失败。",
    pingResultUnknown: "检查返回了未知结果。",
    cdnReasonMatchedSignals: "检测到 CDN 信号。",
    cdnReasonGoogleFingerprint: "检测到 Google 前端服务器指纹。",
    cdnReasonMicrosoftFingerprint: "检测到 Microsoft 服务器指纹。",
    cdnReasonGenericProxyHeaders:
      "发现了缓存或代理标头，但没有匹配到特定提供商的特征。",
    cdnReasonUnreachable: "服务器无法连接到目标。",
    cdnReasonNoKnownSignature: "未检测到已知的 CDN 特征。",
    cdnProviderUnknownProxy: "未知 CDN / 反向代理",
    cdnSignalHeader: "标头",
    cdnSignalHeaderValue: "标头值",
    cdnSignalDns: "DNS",
    reputationDetailRiot: "RIOT",
    reputationDetailThreatType: "IOC 类型",
    reputationDetailC2Status: "C2 状态",
    reputationDetailNetwork: "网络",
    reputationDetailService: "服务",
    asnPolicyRequired: "必需",
    asnPolicyNotRequired: "非必需",
    asnWarningUnknown: "数据提供商返回了额外警告。",
    emailAt: "[at]",
    emailDot: "[dot]",
    localeCookieNotice:
      "功能性 Cookie 会存储您选择的语言。它不用于跟踪或广告。",
    localeStorageNotice:
      "您选择的语言还会存储在此浏览器的本地存储中，并在页面渲染时应用。不会用于跟踪或广告。",
    languageSelectorLabel: "选择语言",
    languageSearchPlaceholder: "搜索语言",
    languageNoMatch: "没有符合条件的语言。",
    structuredDataCategory: "互联网和网络信息工具",
    structuredDataOperatingSystem: "配备现代网络浏览器的任何系统",
    structuredDataBrowserRequirements: "交互式查询需要 JavaScript",
  },
  "zh-TW": {
    pingDatabaseGeneric: "一般 TCP 資料庫",
    pingCustomPort: "自訂連接埠",
    dnsTypeAll: "全部",
    dnsErrorTimeout: "DNS 查詢逾時。",
    dnsErrorTemporary: "DNS 解析器傳回了暫時性錯誤。",
    dnsErrorUnknown: "DNS 查詢失敗。",
    pingResultUnknown: "檢查傳回了未知結果。",
    cdnReasonMatchedSignals: "偵測到 CDN 訊號。",
    cdnReasonGoogleFingerprint: "偵測到 Google 前端伺服器指紋。",
    cdnReasonMicrosoftFingerprint: "偵測到 Microsoft 伺服器指紋。",
    cdnReasonGenericProxyHeaders:
      "發現快取標頭或 Proxy 標頭，但沒有比對到特定供應商的特徵。",
    cdnReasonUnreachable: "伺服器無法連線到目標。",
    cdnReasonNoKnownSignature: "未偵測到已知的 CDN 特徵。",
    cdnProviderUnknownProxy: "未知 CDN / 反向 Proxy",
    cdnSignalHeader: "標頭",
    cdnSignalHeaderValue: "標頭值",
    cdnSignalDns: "DNS",
    reputationDetailRiot: "RIOT",
    reputationDetailThreatType: "IOC 類型",
    reputationDetailC2Status: "C2 狀態",
    reputationDetailNetwork: "網路",
    reputationDetailService: "服務",
    asnPolicyRequired: "必要",
    asnPolicyNotRequired: "非必要",
    asnWarningUnknown: "資料提供者傳回了額外警告。",
    emailAt: "[at]",
    emailDot: "[dot]",
    localeCookieNotice:
      "功能性 Cookie 會儲存您選擇的語言。它不用於追蹤或廣告。",
    localeStorageNotice:
      "您選擇的語言還會儲存在此瀏覽器的本機儲存空間中，並在頁面算繪時套用。不會用於追蹤或廣告。",
    languageSelectorLabel: "選擇語言",
    languageSearchPlaceholder: "搜尋語言",
    languageNoMatch: "沒有符合的語言。",
    structuredDataCategory: "網際網路與網路資訊工具",
    structuredDataOperatingSystem: "配備現代網頁瀏覽器的任何系統",
    structuredDataBrowserRequirements: "互動式查詢需要 JavaScript",
  },
  ar: {
    pingDatabaseGeneric: "قاعدة بيانات TCP عامة",
    pingCustomPort: "منفذ مخصص",
    dnsTypeAll: "الكل",
    dnsErrorTimeout: "انتهت مهلة استعلام DNS.",
    dnsErrorTemporary: "أعاد محلّل DNS خطأً مؤقتًا.",
    dnsErrorUnknown: "فشل بحث DNS.",
    pingResultUnknown: "أعاد الفحص نتيجة غير معروفة.",
    cdnReasonMatchedSignals: "تم اكتشاف إشارات CDN.",
    cdnReasonGoogleFingerprint:
      "تم اكتشاف بصمة خادم الواجهة الأمامية من Google.",
    cdnReasonMicrosoftFingerprint: "تم اكتشاف بصمة خادم Microsoft.",
    cdnReasonGenericProxyHeaders:
      "تم العثور على ترويسات ذاكرة التخزين المؤقت أو وكيل، لكن لم تتطابق أي بصمة خاصة بمزود.",
    cdnReasonUnreachable: "تعذر الوصول إلى الهدف من الخادم.",
    cdnReasonNoKnownSignature: "لم يتم اكتشاف أي بصمة معروفة لـ CDN.",
    cdnProviderUnknownProxy: "CDN / وكيل عكسي غير معروف",
    cdnSignalHeader: "ترويسة",
    cdnSignalHeaderValue: "قيمة الترويسة",
    cdnSignalDns: "DNS",
    reputationDetailRiot: "RIOT",
    reputationDetailThreatType: "نوع IOC",
    reputationDetailC2Status: "حالة C2",
    reputationDetailNetwork: "الشبكة",
    reputationDetailService: "الخدمة",
    asnPolicyRequired: "مطلوب",
    asnPolicyNotRequired: "غير مطلوب",
    asnWarningUnknown: "أعاد مزود البيانات تحذيرًا إضافيًا.",
    emailAt: "[at]",
    emailDot: "[dot]",
    localeCookieNotice:
      "يخزّن ملف تعريف الارتباط الوظيفي لغتك المختارة. ولا يُستخدم للتتبع أو الإعلانات.",
    localeStorageNotice:
      "يُحفظ اختيار اللغة أيضًا في التخزين المحلي لهذا المتصفح ويُطبَّق عند عرض الصفحة. ولا يُستخدم للتتبع أو الإعلانات.",
    languageSelectorLabel: "اختر اللغة",
    languageSearchPlaceholder: "ابحث عن لغة",
    languageNoMatch: "لا توجد لغات مطابقة لبحثك.",
    structuredDataCategory: "أداة معلومات عن الإنترنت والشبكات",
    structuredDataOperatingSystem: "أي نظام مزود بمتصفح ويب حديث",
    structuredDataBrowserRequirements:
      "تتطلب عمليات البحث التفاعلية JavaScript",
  },
  hi: {
    pingDatabaseGeneric: "सामान्य TCP डेटाबेस",
    pingCustomPort: "कस्टम पोर्ट",
    dnsTypeAll: "सभी",
    dnsErrorTimeout: "DNS क्वेरी टाइम आउट हो गई।",
    dnsErrorTemporary: "DNS रिज़ॉल्वर ने अस्थायी त्रुटि लौटाई।",
    dnsErrorUnknown: "DNS लुकअप विफल रहा।",
    pingResultUnknown: "जाँच का परिणाम अज्ञात था।",
    cdnReasonMatchedSignals: "CDN संकेत मिले।",
    cdnReasonGoogleFingerprint: "Google फ्रंटएंड सर्वर का फिंगरप्रिंट मिला।",
    cdnReasonMicrosoftFingerprint: "Microsoft सर्वर का फिंगरप्रिंट मिला।",
    cdnReasonGenericProxyHeaders:
      "कैश या प्रॉक्सी हेडर मिले, लेकिन किसी विशेष प्रदाता का हस्ताक्षर मेल नहीं खाया।",
    cdnReasonUnreachable: "सर्वर से लक्ष्य तक नहीं पहुँचा जा सका।",
    cdnReasonNoKnownSignature: "कोई ज्ञात CDN हस्ताक्षर नहीं मिला।",
    cdnProviderUnknownProxy: "अज्ञात CDN / रिवर्स प्रॉक्सी",
    cdnSignalHeader: "हेडर",
    cdnSignalHeaderValue: "हेडर मान",
    cdnSignalDns: "DNS",
    reputationDetailRiot: "RIOT",
    reputationDetailThreatType: "IOC प्रकार",
    reputationDetailC2Status: "C2 स्थिति",
    reputationDetailNetwork: "नेटवर्क",
    reputationDetailService: "सेवा",
    asnPolicyRequired: "आवश्यक",
    asnPolicyNotRequired: "आवश्यक नहीं",
    asnWarningUnknown: "डेटा प्रदाता ने अतिरिक्त चेतावनी दी।",
    emailAt: "[at]",
    emailDot: "[dot]",
    localeCookieNotice:
      "एक कार्यात्मक कुकी आपकी चुनी हुई भाषा संग्रहीत करती है। इसका उपयोग ट्रैकिंग या विज्ञापन के लिए नहीं किया जाता है।",
    localeStorageNotice:
      "आपकी चुनी हुई भाषा इस ब्राउज़र के लोकल स्टोरेज में भी संग्रहीत होती है और पृष्ठ प्रदर्शित होने पर लागू होती है। इसका उपयोग ट्रैकिंग या विज्ञापन के लिए नहीं किया जाता है।",
    languageSelectorLabel: "भाषा चुनें",
    languageSearchPlaceholder: "भाषाएँ खोजें",
    languageNoMatch: "आपकी खोज से कोई भाषा मेल नहीं खाती।",
    structuredDataCategory: "इंटरनेट और नेटवर्क की जानकारी का उपकरण",
    structuredDataOperatingSystem: "आधुनिक वेब ब्राउज़र वाला कोई भी सिस्टम",
    structuredDataBrowserRequirements:
      "इंटरैक्टिव खोज के लिए JavaScript आवश्यक है",
  },
  id: {
    pingDatabaseGeneric: "Basis data TCP umum",
    pingCustomPort: "Port khusus",
    dnsTypeAll: "Semua",
    dnsErrorTimeout: "Kueri DNS habis waktu.",
    dnsErrorTemporary: "Resolver DNS mengembalikan kesalahan sementara.",
    dnsErrorUnknown: "Pencarian DNS gagal.",
    pingResultUnknown: "Pemeriksaan mengembalikan hasil yang tidak dikenal.",
    cdnReasonMatchedSignals: "Sinyal CDN terdeteksi.",
    cdnReasonGoogleFingerprint:
      "Fingerprint server frontend Google terdeteksi.",
    cdnReasonMicrosoftFingerprint: "Fingerprint server Microsoft terdeteksi.",
    cdnReasonGenericProxyHeaders:
      "Header cache atau proxy ditemukan, tetapi tidak ada tanda tangan khusus penyedia yang cocok.",
    cdnReasonUnreachable: "Target tidak dapat dijangkau dari server.",
    cdnReasonNoKnownSignature: "Tidak ditemukan tanda tangan CDN yang dikenal.",
    cdnProviderUnknownProxy: "CDN / reverse proxy tidak dikenal",
    cdnSignalHeader: "header",
    cdnSignalHeaderValue: "nilai header",
    cdnSignalDns: "DNS",
    reputationDetailRiot: "RIOT",
    reputationDetailThreatType: "Jenis IOC",
    reputationDetailC2Status: "Status C2",
    reputationDetailNetwork: "Jaringan",
    reputationDetailService: "Layanan",
    asnPolicyRequired: "Wajib",
    asnPolicyNotRequired: "Tidak wajib",
    asnWarningUnknown: "Penyedia data mengembalikan peringatan tambahan.",
    emailAt: "[at]",
    emailDot: "[dot]",
    localeCookieNotice:
      "Cookie fungsional menyimpan pilihan bahasa Anda. Cookie ini tidak digunakan untuk pelacakan atau iklan.",
    localeStorageNotice:
      "Pilihan bahasa Anda juga disimpan dalam penyimpanan lokal peramban ini dan diterapkan saat halaman ditampilkan. Pilihan ini tidak digunakan untuk pelacakan atau iklan.",
    languageSelectorLabel: "Pilih bahasa",
    languageSearchPlaceholder: "Cari bahasa",
    languageNoMatch: "Tidak ada bahasa yang cocok dengan pencarian.",
    structuredDataCategory: "Alat informasi internet dan jaringan",
    structuredDataOperatingSystem: "Sistem apa pun dengan peramban web modern",
    structuredDataBrowserRequirements:
      "Memerlukan JavaScript untuk pencarian interaktif",
  },
  cs: {
    pingDatabaseGeneric: "Obecná databáze TCP",
    pingCustomPort: "Vlastní port",
    dnsTypeAll: "Vše",
    dnsErrorTimeout: "Dotaz DNS vypršel.",
    dnsErrorTemporary: "DNS resolver vrátil dočasnou chybu.",
    dnsErrorUnknown: "Vyhledávání DNS selhalo.",
    pingResultUnknown: "Kontrola vrátila neznámý výsledek.",
    cdnReasonMatchedSignals: "Byly zjištěny signály CDN.",
    cdnReasonGoogleFingerprint: "Byl zjištěn otisk serveru frontend Google.",
    cdnReasonMicrosoftFingerprint: "Byl zjištěn otisk serveru Microsoft.",
    cdnReasonGenericProxyHeaders:
      "Byly nalezeny hlavičky cache nebo proxy, ale neshodl se žádný podpis konkrétního poskytovatele.",
    cdnReasonUnreachable: "Ze serveru se nepodařilo dosáhnout cíle.",
    cdnReasonNoKnownSignature: "Nebyl zjištěn žádný známý podpis CDN.",
    cdnProviderUnknownProxy: "Neznámý CDN / reverzní proxy",
    cdnSignalHeader: "hlavička",
    cdnSignalHeaderValue: "hodnota hlavičky",
    cdnSignalDns: "DNS",
    reputationDetailRiot: "RIOT",
    reputationDetailThreatType: "Typ IOC",
    reputationDetailC2Status: "Stav C2",
    reputationDetailNetwork: "Síť",
    reputationDetailService: "Služba",
    asnPolicyRequired: "Povinné",
    asnPolicyNotRequired: "Nepovinné",
    asnWarningUnknown: "Poskytovatel dat vrátil další upozornění.",
    emailAt: "[at]",
    emailDot: "[dot]",
    localeCookieNotice:
      "Funkční cookie ukládá vybraný jazyk. Nepoužívá se k sledování ani reklamě.",
    localeStorageNotice:
      "Vybraný jazyk se ukládá také do lokálního úložiště tohoto prohlížeče a použije se při vykreslení stránky. Nepoužívá se ke sledování ani k reklamě.",
    languageSelectorLabel: "Vybrat jazyk",
    languageSearchPlaceholder: "Hledat jazyk",
    languageNoMatch: "Žádný jazyk neodpovídá hledání.",
    structuredDataCategory: "Nástroj pro informace o internetu a sítích",
    structuredDataOperatingSystem:
      "Jakýkoli systém s moderním webovým prohlížečem",
    structuredDataBrowserRequirements:
      "Pro interaktivní vyhledávání je nutný JavaScript",
  },
  sv: {
    pingDatabaseGeneric: "Generisk TCP-databas",
    pingCustomPort: "Anpassad port",
    dnsTypeAll: "Alla",
    dnsErrorTimeout: "DNS-frågan tog för lång tid.",
    dnsErrorTemporary: "DNS-resolvern returnerade ett tillfälligt fel.",
    dnsErrorUnknown: "DNS-sökningen misslyckades.",
    pingResultUnknown: "Kontrollen gav ett okänt resultat.",
    cdnReasonMatchedSignals: "CDN-signaler upptäcktes.",
    cdnReasonGoogleFingerprint:
      "Fingeravtryck för Googles frontendserver upptäcktes.",
    cdnReasonMicrosoftFingerprint:
      "Fingeravtryck för Microsoft-server upptäcktes.",
    cdnReasonGenericProxyHeaders:
      "Cache- eller proxyhuvud hittades, men ingen leverantörsspecifik signatur matchade.",
    cdnReasonUnreachable: "Målet kunde inte nås från servern.",
    cdnReasonNoKnownSignature: "Ingen känd CDN-signatur upptäcktes.",
    cdnProviderUnknownProxy: "Okänd CDN / reverse proxy",
    cdnSignalHeader: "huvud",
    cdnSignalHeaderValue: "huvudvärde",
    cdnSignalDns: "DNS",
    reputationDetailRiot: "RIOT",
    reputationDetailThreatType: "IOC-typ",
    reputationDetailC2Status: "C2-status",
    reputationDetailNetwork: "Nätverk",
    reputationDetailService: "Tjänst",
    asnPolicyRequired: "Obligatoriskt",
    asnPolicyNotRequired: "Inte obligatoriskt",
    asnWarningUnknown: "Dataleverantören returnerade en ytterligare varning.",
    emailAt: "[at]",
    emailDot: "[dot]",
    localeCookieNotice:
      "En funktionell cookie lagrar ditt språkval. Den används inte för spårning eller annonsering.",
    localeStorageNotice:
      "Ditt språkval sparas också i webbläsarens lokala lagring och tillämpas när sidan renderas. Det används inte för spårning eller annonsering.",
    languageSelectorLabel: "Välj språk",
    languageSearchPlaceholder: "Sök språk",
    languageNoMatch: "Inga språk matchar sökningen.",
    structuredDataCategory: "Verktyg för information om internet och nätverk",
    structuredDataOperatingSystem: "Alla system med en modern webbläsare",
    structuredDataBrowserRequirements:
      "Kräver JavaScript för interaktiva sökningar",
  },
  da: {
    pingDatabaseGeneric: "Generisk TCP-database",
    pingCustomPort: "Brugerdefineret port",
    dnsTypeAll: "Alle",
    dnsErrorTimeout: "DNS-forespørgslen fik timeout.",
    dnsErrorTemporary: "DNS-resolveren returnerede en midlertidig fejl.",
    dnsErrorUnknown: "DNS-opslaget mislykkedes.",
    pingResultUnknown: "Kontrollen returnerede et ukendt resultat.",
    cdnReasonMatchedSignals: "CDN-signaler blev registreret.",
    cdnReasonGoogleFingerprint:
      "Fingeraftryk fra Googles frontendserver blev registreret.",
    cdnReasonMicrosoftFingerprint:
      "Fingeraftryk fra Microsoft-server blev registreret.",
    cdnReasonGenericProxyHeaders:
      "Cache- eller proxy-headere blev fundet, men ingen providerspecifik signatur passede.",
    cdnReasonUnreachable: "Målet kunne ikke nås fra serveren.",
    cdnReasonNoKnownSignature: "Ingen kendt CDN-signatur blev registreret.",
    cdnProviderUnknownProxy: "Ukendt CDN / reverse proxy",
    cdnSignalHeader: "header",
    cdnSignalHeaderValue: "headerværdi",
    cdnSignalDns: "DNS",
    reputationDetailRiot: "RIOT",
    reputationDetailThreatType: "IOC-type",
    reputationDetailC2Status: "C2-status",
    reputationDetailNetwork: "Netværk",
    reputationDetailService: "Tjeneste",
    asnPolicyRequired: "Påkrævet",
    asnPolicyNotRequired: "Ikke påkrævet",
    asnWarningUnknown: "Dataleverandøren returnerede en yderligere advarsel.",
    emailAt: "[at]",
    emailDot: "[dot]",
    localeCookieNotice:
      "En funktionel cookie gemmer dit sprogval. Den bruges ikke til sporing eller annoncer.",
    localeStorageNotice:
      "Dit sprogval gemmes også i denne browsers lokale lagring og anvendes, når siden vises. Det bruges ikke til sporing eller annoncer.",
    languageSelectorLabel: "Vælg sprog",
    languageSearchPlaceholder: "Søg sprog",
    languageNoMatch: "Ingen sprog matcher din søgning.",
    structuredDataCategory: "Værktøj til information om internet og netværk",
    structuredDataOperatingSystem: "Alle systemer med en moderne webbrowser",
    structuredDataBrowserRequirements:
      "Kræver JavaScript til interaktive søgninger",
  },
  nb: {
    pingDatabaseGeneric: "Generisk TCP-database",
    pingCustomPort: "Egendefinert port",
    dnsTypeAll: "Alle",
    dnsErrorTimeout: "DNS-forespørselen tok for lang tid.",
    dnsErrorTemporary: "DNS-løseren returnerte en midlertidig feil.",
    dnsErrorUnknown: "DNS-oppslaget mislyktes.",
    pingResultUnknown: "Kontrollen ga et ukjent resultat.",
    cdnReasonMatchedSignals: "CDN-signaler ble oppdaget.",
    cdnReasonGoogleFingerprint:
      "Fingeravtrykk for Googles frontendserver ble oppdaget.",
    cdnReasonMicrosoftFingerprint:
      "Fingeravtrykk for Microsoft-server ble oppdaget.",
    cdnReasonGenericProxyHeaders:
      "Cache- eller proxyhoder ble funnet, men ingen leverandørspesifikk signatur passet.",
    cdnReasonUnreachable: "Målet kunne ikke nås fra serveren.",
    cdnReasonNoKnownSignature: "Ingen kjent CDN-signatur ble oppdaget.",
    cdnProviderUnknownProxy: "Ukjent CDN / omvendt proxy",
    cdnSignalHeader: "header",
    cdnSignalHeaderValue: "header-verdi",
    cdnSignalDns: "DNS",
    reputationDetailRiot: "RIOT",
    reputationDetailThreatType: "IOC-type",
    reputationDetailC2Status: "C2-status",
    reputationDetailNetwork: "Nettverk",
    reputationDetailService: "Tjeneste",
    asnPolicyRequired: "Påkrevd",
    asnPolicyNotRequired: "Ikke påkrevd",
    asnWarningUnknown: "Dataleverandøren returnerte en ytterligere advarsel.",
    emailAt: "[at]",
    emailDot: "[dot]",
    localeCookieNotice:
      "En funksjonell cookie lagrer språkvalget ditt. Den brukes ikke til sporing eller reklame.",
    localeStorageNotice:
      "Språkvalget ditt lagres også i nettleserens lokale lagring og tas i bruk når siden vises. Det brukes ikke til sporing eller reklame.",
    languageSelectorLabel: "Velg språk",
    languageSearchPlaceholder: "Søk språk",
    languageNoMatch: "Ingen språk samsvarer med søket.",
    structuredDataCategory: "Verktøy for informasjon om internett og nettverk",
    structuredDataOperatingSystem: "Alle systemer med en moderne nettleser",
    structuredDataBrowserRequirements: "Krever JavaScript for interaktive søk",
  },
  fi: {
    pingDatabaseGeneric: "Yleinen TCP-tietokanta",
    pingCustomPort: "Mukautettu portti",
    dnsTypeAll: "Kaikki",
    dnsErrorTimeout: "DNS-kysely aikakatkaisti.",
    dnsErrorTemporary: "DNS-ratkaisija palautti tilapäisen virheen.",
    dnsErrorUnknown: "DNS-haku epäonnistui.",
    pingResultUnknown: "Tarkistus palautti tuntemattoman tuloksen.",
    cdnReasonMatchedSignals: "CDN-signaaleja havaittiin.",
    cdnReasonGoogleFingerprint:
      "Googlen frontend-palvelimen sormenjälki havaittiin.",
    cdnReasonMicrosoftFingerprint:
      "Microsoft-palvelimen sormenjälki havaittiin.",
    cdnReasonGenericProxyHeaders:
      "Välimuisti- tai proxyotsakkeita löytyi, mutta yksikään toimittajakohtainen allekirjoitus ei täsmännyt.",
    cdnReasonUnreachable: "Kohdetta ei voitu tavoittaa palvelimelta.",
    cdnReasonNoKnownSignature:
      "Yhtään tunnettua CDN-allekirjoitusta ei havaittu.",
    cdnProviderUnknownProxy: "Tuntematon CDN / reverse proxy",
    cdnSignalHeader: "otsake",
    cdnSignalHeaderValue: "otsakkeen arvo",
    cdnSignalDns: "DNS",
    reputationDetailRiot: "RIOT",
    reputationDetailThreatType: "IOC-tyyppi",
    reputationDetailC2Status: "C2-tila",
    reputationDetailNetwork: "Verkko",
    reputationDetailService: "Palvelu",
    asnPolicyRequired: "Vaaditaan",
    asnPolicyNotRequired: "Ei vaadita",
    asnWarningUnknown: "Tietojentarjoaja palautti ylimääräisen varoituksen.",
    emailAt: "[at]",
    emailDot: "[dot]",
    localeCookieNotice:
      "Toiminnallinen eväste tallentaa kielivalintasi. Sitä ei käytetä seurantaan eikä mainontaan.",
    localeStorageNotice:
      "Kielivalintasi tallennetaan myös selaimen paikalliseen tallennustilaan ja otetaan käyttöön sivua renderöidessä. Sitä ei käytetä seurantaan eikä mainontaan.",
    languageSelectorLabel: "Valitse kieli",
    languageSearchPlaceholder: "Etsi kieltä",
    languageNoMatch: "Yksikään kieli ei vastaa hakua.",
    structuredDataCategory: "Työkalu internet- ja verkkotietoihin",
    structuredDataOperatingSystem:
      "Kaikki järjestelmät, joissa on moderni verkkoselain",
    structuredDataBrowserRequirements:
      "Vaatii JavaScriptin vuorovaikutteisiin hakuihin",
  },
  el: {
    pingDatabaseGeneric: "Γενική βάση δεδομένων TCP",
    pingCustomPort: "Προσαρμοσμένη θύρα",
    dnsTypeAll: "Όλα",
    dnsErrorTimeout: "Το ερώτημα DNS έληξε λόγω χρονικού ορίου.",
    dnsErrorTemporary: "Ο αναλυτής DNS επέστρεψε προσωρινή αστοχία.",
    dnsErrorUnknown: "Η αναζήτηση DNS απέτυχε.",
    pingResultUnknown: "Ο έλεγχος επέστρεψε άγνωστο αποτέλεσμα.",
    cdnReasonMatchedSignals: "Ανιχνεύθηκαν σήματα CDN.",
    cdnReasonGoogleFingerprint:
      "Ανιχνεύτηκε αποτύπωμα διακομιστή frontend της Google.",
    cdnReasonMicrosoftFingerprint:
      "Ανιχνεύτηκε αποτύπωμα διακομιστή Microsoft.",
    cdnReasonGenericProxyHeaders:
      "Βρέθηκαν κεφαλίδες cache ή proxy, αλλά δεν ταίριαξε καμία υπογραφή συγκεκριμένου παρόχου.",
    cdnReasonUnreachable:
      "Δεν ήταν δυνατή η πρόσβαση στον στόχο από τον διακομιστή.",
    cdnReasonNoKnownSignature: "Δεν ανιχνεύθηκε καμία γνωστή υπογραφή CDN.",
    cdnProviderUnknownProxy: "Άγνωστο CDN / reverse proxy",
    cdnSignalHeader: "κεφαλίδα",
    cdnSignalHeaderValue: "τιμή κεφαλίδας",
    cdnSignalDns: "DNS",
    reputationDetailRiot: "RIOT",
    reputationDetailThreatType: "Τύπος IOC",
    reputationDetailC2Status: "Κατάσταση C2",
    reputationDetailNetwork: "Δίκτυο",
    reputationDetailService: "Υπηρεσία",
    asnPolicyRequired: "Απαιτείται",
    asnPolicyNotRequired: "Δεν απαιτείται",
    asnWarningUnknown: "Ο πάροχος δεδομένων επέστρεψε πρόσθετη προειδοποίηση.",
    emailAt: "[at]",
    emailDot: "[dot]",
    localeCookieNotice:
      "Ένα λειτουργικό cookie αποθηκεύει τη γλωσσική επιλογή σας. Δεν χρησιμοποιείται για παρακολούθηση ή διαφημίσεις.",
    localeStorageNotice:
      "Η γλωσσική σας επιλογή αποθηκεύεται επίσης στον τοπικό χώρο αποθήκευσης αυτού του προγράμματος περιήγησης και εφαρμόζεται όταν εμφανίζεται η σελίδα. Δεν χρησιμοποιείται για παρακολούθηση ή διαφημίσεις.",
    languageSelectorLabel: "Επιλέξτε γλώσσα",
    languageSearchPlaceholder: "Αναζήτηση γλώσσας",
    languageNoMatch: "Δεν υπάρχουν γλώσσες που να ταιριάζουν με την αναζήτηση.",
    structuredDataCategory:
      "Εργαλείο πληροφοριών για το Διαδίκτυο και τα δίκτυα",
    structuredDataOperatingSystem:
      "Οποιοδήποτε σύστημα με σύγχρονο περιηγητή ιστού",
    structuredDataBrowserRequirements:
      "Απαιτεί JavaScript για διαδραστικές αναζητήσεις",
  },
  ro: {
    pingDatabaseGeneric: "Bază de date TCP generică",
    pingCustomPort: "Port personalizat",
    dnsTypeAll: "Toate",
    dnsErrorTimeout: "Interogarea DNS a expirat.",
    dnsErrorTemporary: "Rezolverul DNS a returnat o eroare temporară.",
    dnsErrorUnknown: "Căutarea DNS a eșuat.",
    pingResultUnknown: "Verificarea a returnat un rezultat necunoscut.",
    cdnReasonMatchedSignals: "Au fost detectate semnale CDN.",
    cdnReasonGoogleFingerprint:
      "A fost detectată amprenta serverului frontend Google.",
    cdnReasonMicrosoftFingerprint:
      "A fost detectată amprenta serverului Microsoft.",
    cdnReasonGenericProxyHeaders:
      "Au fost găsite anteturi cache sau proxy, dar nicio semnătură specifică furnizorului nu s-a potrivit.",
    cdnReasonUnreachable: "Nu s-a putut ajunge la țintă de pe server.",
    cdnReasonNoKnownSignature:
      "Nu a fost detectată nicio semnătură CDN cunoscută.",
    cdnProviderUnknownProxy: "CDN / proxy invers necunoscut",
    cdnSignalHeader: "antet",
    cdnSignalHeaderValue: "valoarea antetului",
    cdnSignalDns: "DNS",
    reputationDetailRiot: "RIOT",
    reputationDetailThreatType: "Tip IOC",
    reputationDetailC2Status: "Stare C2",
    reputationDetailNetwork: "Rețea",
    reputationDetailService: "Serviciu",
    asnPolicyRequired: "Obligatoriu",
    asnPolicyNotRequired: "Nu este obligatoriu",
    asnWarningUnknown:
      "Furnizorul de date a returnat o avertizare suplimentară.",
    emailAt: "[at]",
    emailDot: "[dot]",
    localeCookieNotice:
      "Un cookie funcțional stochează limba selectată. Acesta nu este folosit pentru urmărire sau publicitate.",
    localeStorageNotice:
      "Limba selectată este stocată și în stocarea locală a acestui browser și se aplică la afișarea paginii. Nu este folosită pentru urmărire sau publicitate.",
    languageSelectorLabel: "Selectați limba",
    languageSearchPlaceholder: "Caută limbi",
    languageNoMatch: "Nicio limbă nu corespunde căutării.",
    structuredDataCategory:
      "Instrument de informații despre Internet și rețele",
    structuredDataOperatingSystem: "Orice sistem cu un browser web modern",
    structuredDataBrowserRequirements:
      "Necesită JavaScript pentru căutări interactive",
  },
  tr: {
    pingDatabaseGeneric: "Genel TCP veritabanı",
    pingCustomPort: "Özel port",
    dnsTypeAll: "Tümü",
    dnsErrorTimeout: "DNS sorgusu zaman aşımına uğradı.",
    dnsErrorTemporary: "DNS çözümleyici geçici bir hata döndürdü.",
    dnsErrorUnknown: "DNS araması başarısız oldu.",
    pingResultUnknown: "Kontrol bilinmeyen bir sonuç döndürdü.",
    cdnReasonMatchedSignals: "CDN sinyalleri algılandı.",
    cdnReasonGoogleFingerprint:
      "Google frontend sunucusunun parmak izi algılandı.",
    cdnReasonMicrosoftFingerprint:
      "Microsoft sunucusunun parmak izi algılandı.",
    cdnReasonGenericProxyHeaders:
      "Önbellek veya proxy başlıkları bulundu, ancak sağlayıcıya özgü bir imza eşleşmedi.",
    cdnReasonUnreachable: "Sunucudan hedefe ulaşılamadı.",
    cdnReasonNoKnownSignature: "Bilinen bir CDN imzası algılanmadı.",
    cdnProviderUnknownProxy: "Bilinmeyen CDN / ters proxy",
    cdnSignalHeader: "başlık",
    cdnSignalHeaderValue: "başlık değeri",
    cdnSignalDns: "DNS",
    reputationDetailRiot: "RIOT",
    reputationDetailThreatType: "IOC türü",
    reputationDetailC2Status: "C2 durumu",
    reputationDetailNetwork: "Ağ",
    reputationDetailService: "Hizmet",
    asnPolicyRequired: "Zorunlu",
    asnPolicyNotRequired: "Zorunlu değil",
    asnWarningUnknown: "Veri sağlayıcı ek bir uyarı döndürdü.",
    emailAt: "[at]",
    emailDot: "[dot]",
    localeCookieNotice:
      "İşlevsel bir çerez seçtiğiniz dili saklar. İzleme veya reklam için kullanılmaz.",
    localeStorageNotice:
      "Seçtiğiniz dil ayrıca bu tarayıcının yerel deposunda saklanır ve sayfa görüntülenirken uygulanır. İzleme veya reklam için kullanılmaz.",
    languageSelectorLabel: "Dil seçin",
    languageSearchPlaceholder: "Dil ara",
    languageNoMatch: "Aramanızla eşleşen bir dil yok.",
    structuredDataCategory: "İnternet ve ağ bilgileri aracı",
    structuredDataOperatingSystem:
      "Modern bir web tarayıcısına sahip herhangi bir sistem",
    structuredDataBrowserRequirements:
      "Etkileşimli aramalar için JavaScript gerekir",
  },
};

export function getUiCopy(locale: Locale): UiCopy {
  return uiCopy[locale] ?? uiCopy.en;
}
