# Conectar a pasta do Google Drive (pelo celular)

O site lê as fotos e vídeos de uma pasta do seu Google Drive, descobre a data de cada um e monta a linha do tempo sozinho.
Tudo acontece no seu navegador: o login é o do próprio Google, o site só **lê** (nunca apaga nem muda nada) e não existe servidor nosso no meio.

Dá para fazer tudo pelo iPhone, no Safari. Leva uns 15 minutos, uma vez só.

## 1. Juntar as fotos numa pasta do Drive

1. No app do Google Drive, toque em **+ › Pasta** e crie uma pasta, por exemplo **Dante**.
2. Dentro dela, toque em **+ › Fazer upload › Fotos e vídeos** e escolha as fotos e vídeos do Dante.
3. Pode criar subpastas se quiser (ex.: `Ultrassom`, `Praia 2025`). O site lê todas.

Dicas que o site entende:

- **Subpasta com "ultrassom" ou "usg" no nome** → as fotos viram ultrassom na linha do tempo.
- **Estrela (⭐) no Drive** → a foto vira um **marco** (aparece maior).
- **Descrição do arquivo no Drive** (⋯ › Detalhes) → vira a legenda.
- Nome do arquivo que não for de câmera (ex.: `Primeiro banho.jpg`) também vira legenda.

## 2. Criar o "código do Google" (uma vez)

O Google exige que todo site que lê o Drive tenha um código próprio, o **ID do cliente**. Ele não é senha e pode ficar no site.

1. Abra **https://console.cloud.google.com** no Safari e entre com a mesma conta do Drive. Aceite os termos se pedir.
2. No topo, toque em **Selecionar projeto › Novo projeto**, nome `Dante`, **Criar**.
3. Abra **https://console.cloud.google.com/apis/library/drive.googleapis.com** e toque em **Ativar** (Google Drive API).
4. Abra **https://console.cloud.google.com/auth/overview** e toque em **Começar** (Get started):
   - Nome do app: `Linha do tempo do Dante`; e-mail de suporte: o seu.
   - Público (Audience): **Externo**.
   - Contato: o seu e-mail. Concorde e **Criar**.
5. Em **Público (Audience) › Usuários de teste › Adicionar usuários**, coloque o seu e-mail do Gmail (e de quem mais for ver). Salvar.
6. Em **Clientes (Clients) › Criar cliente**:
   - Tipo: **Aplicativo da Web**.
   - **Origens JavaScript autorizadas › Adicionar URI**: `https://mu1t4tr3t4.github.io`
   - **Criar**. Copie o **ID do cliente** (termina em `.apps.googleusercontent.com`).

## 3. Abrir o site e conectar

1. Abra **https://mu1t4tr3t4.github.io/line-of-life/** no iPhone.
2. Toque em **Conectar Drive** (canto de baixo), cole o ID do cliente e toque em **Salvar**.
3. Toque em **Entrar com Google** e escolha sua conta.
   - Vai aparecer "O Google não verificou este app". É normal para app pessoal: toque em **Avançado › Acessar Linha do tempo do Dante** e depois **Continuar**.
4. Busque a pasta (já vem "Dante" escrito) ou cole o link dela (no Drive: ⋯ › Copiar link) e toque nela.
5. Pronto. A linha do tempo aparece com as suas fotos.

Dica: no Safari, **Compartilhar › Adicionar à Tela de Início** deixa o site com ícone, como um app.

Quando colocar fotos novas no Drive, abra o site, toque em **N no Drive › Atualizar agora**.

## De onde vem a data de cada arquivo

Na ordem, o site usa a primeira que encontrar:

1. **Foto:** a data gravada pela câmera (EXIF), que o Drive já lê.
2. **Vídeo:** a data gravada dentro do arquivo (lê só alguns kilobytes, sem baixar o vídeo).
3. **Data no nome do arquivo** (ex.: `IMG_20240105_142210.jpg`, `VID-20240105-WA0003.mp4`, `2024-01-05 ...`).
4. Se nada disso existir: a data mais antiga entre "criado" e "modificado" no Drive.

Na foto aberta, a linha pequena embaixo da data diz de onde ela veio.

## Publicar o site (GitHub Pages)

Uma vez só, no GitHub: **Settings › Pages › Source: GitHub Actions**. Depois, cada vez que algo entra na branch `main`, o site é publicado sozinho em `https://mu1t4tr3t4.github.io/line-of-life/`.

Opcional: para não precisar colar o ID do cliente em cada aparelho, crie a variável **Settings › Secrets and variables › Actions › Variables › `GOOGLE_CLIENT_ID`** com o ID e rode a publicação de novo (aba **Actions › Publicar no GitHub Pages › Run workflow**).

## Limites desta versão

- Cada aparelho entra com o próprio login do Google (a conta precisa ter acesso à pasta e estar nos usuários de teste).
  Para a família e a TV verem sem login, o caminho é a conta de serviço do PR "Etapa 2".
- O login vale 1 hora; depois disso o site continua mostrando a linha do tempo salva no aparelho, e pede para entrar de novo só para atualizar ou tocar vídeos.
- Vídeos são baixados quando você toca no play (vídeos longos demoram no 4G).
