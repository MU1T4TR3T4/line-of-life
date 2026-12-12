# Quadro do Dante na TV Samsung

Um app de TV que fica com ícone na tela inicial. Apertou, abre direto o porta-retrato em tela cheia.
É só um "atalho" para a página `/quadro` do site publicado, então tudo que muda no site aparece na TV sem reinstalar.

## No dia a dia

- **Pelo controle:** botão Home, ícone **Quadro do Dante**, OK.
- **Pelo celular:** app SmartThings, TV, Apps, Quadro do Dante.
- No quadro: `OK` opções, `◀ ▶` trocar foto, `⏯` pausar, `Voltar` fecha.

## Instalar (uma vez só, pelo computador)

Precisa do site já publicado e da TV e do computador no mesmo Wi-Fi.

1. Em `index.html`, troque `QUADRO_URL` pelo endereço do site (ex. `https://dante.vercel.app/quadro`).
2. Na TV: Apps, depois digite `12345` no controle. Ligue o **Developer mode**, coloque o IP do computador e reinicie a TV.
3. No computador: instale o Tizen Studio com a extensão "Samsung TV Extension" e crie um certificado **Samsung** (Certificate Manager, entrar com conta Samsung, incluir a TV pelo DUID).
4. No Device Manager do Tizen Studio, adicione a TV pelo IP e conecte.
5. Importe esta pasta como projeto Web e use **Run As > Tizen Web Application**. O ícone aparece na tela inicial da TV.

Guia oficial: https://developer.samsung.com/smarttv/develop/getting-started/using-sdk/tv-device.html
