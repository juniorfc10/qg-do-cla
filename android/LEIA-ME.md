# QG do Clã — app Android

App que abre o QG do Clã (https://qg-do-cla.vercel.app) numa tela própria: ícone na tela inicial,
tela cheia, botão voltar do Android, puxar para baixo para atualizar e aviso quando estiver sem internet.
Tudo o que muda no site aparece no app na hora, sem instalar versão nova.

## Abrir no Android Studio
1. **File → Open** e escolha esta pasta `android`.
2. Espere o Gradle sincronizar (na primeira vez ele baixa o que falta).
3. **Build → Build App Bundle(s) / APK(s) → Build APK(s)**.
4. O APK fica em `app/build/outputs/apk/debug/app-debug.apk` (ou `release` se escolher o build de release).

## APK pronto, sem Android Studio
O GitHub gera o APK sozinho sempre que algo nesta pasta muda e publica em:
**https://qg-do-cla.vercel.app/app/qg-do-cla.apk** (também tem o botão na tela de login do site).

## Instalar no celular
Abra o link do APK no celular → baixar → abrir o arquivo → permitir "instalar apps desta fonte" → Instalar.
Versões novas instalam por cima da antiga (a assinatura é sempre a mesma: `app/qg-do-cla.jks`).

## Login no app
Digite o e-mail e use o **código de 6 dígitos** do e-mail (para isso o modelo de e-mail do Supabase
precisa ter a linha `Código: {{ .Token }}`). O login fica salvo no app.

## Mudar versão
Em `app/build.gradle.kts`, aumente `versionCode` (e `versionName`) quando mudar algo nativo.
