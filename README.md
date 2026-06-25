# Monitor SEFAZ

<p align="center">
  <img src="screenshots/demo.png" alt="Monitor SEFAZ" width="512" style="max-width:100%;height:auto;">
</p>

Extensao para Brave/Chrome que monitora em tempo real o status dos servicos da SEFAZ (NF-e, NFC-e, CT-e, MDF-e) em todos os estados brasileiros e dispara notificacao nativa do Windows quando ha instabilidade ou queda.

## Funcionalidades

- **Monitoramento continuo** a cada 1 minuto (configuravel de 30s a 10min)
- **4 servicos**: NF-e, NFC-e, CT-e e MDF-e
- **27 estados**: todas as UFs brasileiras
- **Selecao por estado**: escolha exatamente quais estados monitorar nas configuracoes
- **Notificacao nativa do Windows** quando um servico cair ou oscilar
- **Badge no icone** com numero de estados com problema
- **Popup com grid compacto** mostrando status + latencia de cada UF
- **Layout moderno escuro** com barras de latencia e indicadores visuais
- **Tema escuro** com glassmorphism e animacoes

## Instalacao

### Brave

1. Abra o Brave e digite na barra de enderecos:
   ```
   brave://extensions
   ```
2. Ative o **Modo do desenvolvedor** (canto superior direito)
3. Clique em **Carregar sem compactacao**
4. Selecione a pasta `ext-sefaz`
5. A extensao aparecera na barra de ferramentas (icone ao lado da barra de enderecos)

### Chrome

1. Abra o Chrome e digite:
   ```
   chrome://extensions
   ```
2. Ative o **Modo do desenvolvedor**
3. Clique em **Carregar sem compactacao**
4. Selecione a pasta `ext-sefaz`

### Edge

1. Abra o Edge e digite:
   ```
   edge://extensions
   ```
2. Ative o **Modo do desenvolvedor**
3. Clique em **Carregar sem compactacao**
4. Selecione a pasta `ext-sefaz`

## Primeiros passos

Apos instalar:

1. Clique no icone da extensao na barra de ferramentas
2. O popup exibira o status de todos os servicos e estados
3. Clique com botao direito no icone > **Opcoes** para configurar:
   - Quais servicos monitorar (NF-e, NFC-e, CT-e, MDF-e)
   - Quais estados monitorar (selecione por regiao ou individualmente)
   - Intervalo de verificacao
   - Ativar/desativar notificacoes

## Fontes de dados

| Servico | Fonte | Metodo |
|---|---|---|
| NF-e / NFC-e | monitor.tecnospeed.com.br | API JSON (`/monitores?stateStatus=true&doc=nfe`) |
| CT-e | monitor.tecnospeed.com.br | API JSON (`/monitores?stateStatus=true&doc=cte`) |
| MDF-e | api.monitorsefaz.com.br | API JSON (`/api/v1/status/{UF}?service=MDFeStatusServico`) |

A extensao NAO consulta os portais oficiais da SEFAZ diretamente (bloqueados por CORS). Em vez disso, utiliza APIs publicas de terceiros que ja consolidam essas informacoes.

## Como funciona

1. O **service worker** (background.js) executa em segundo plano
2. A cada ciclo, faz requisicoes paralelas para as APIs
3. Os dados sao salvos no `chrome.storage.local`
4. Se detectar mudanca de verde para vermelho/amarelo em algum estado, dispara notificacao
5. O popup exibe os dados salvos quando voce clica no icone
6. O badge no icone mostra quantos estados estao com problema

## Estrutura de arquivos

```
ext-sefaz/
  manifest.json        # Configuracao da extensao (MV3)
  background.js        # Service worker com as APIs
  popup.html           # Popup principal
  popup.js             # Logica de renderizacao do popup
  options.html         # Pagina de configuracoes
  options.js           # Logica das configuracoes
  styles.css           # Tema escuro moderno
  icons/               # Icones 16x16, 48x48, 128x128
  _locales/            # Traducao pt_BR
  screenshots/         # Screenshots
```

## Nota

Esta e uma ferramenta independente. Nao e afiliada ou oficial da Secretaria da Fazenda ou Receita Federal.
