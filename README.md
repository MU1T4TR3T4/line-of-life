# Linha do tempo do Dante

Site da família com a história do Dante, do primeiro ultrassom até hoje.

- **Computador:** Rio da vida, uma linha horizontal com polaroids que balançam, inclinam em 3D e abrem em tela cheia.
- **Celular:** Álbum de capítulos por idade, com modo histórias.
- **Fotos:** ficam no Google Drive da família (etapa 2). Por enquanto o app usa momentos de exemplo em `src/lib/sample.ts`.

## Rodar

```bash
npm install
npm run dev
```

Abra http://localhost:3000. Para forçar um modo: `?modo=rio` ou `?modo=album`.

## Porta-retrato (Smart TV, tablet, celular)

Abra `/quadro` no navegador da TV (ou espelhe/transmita a aba do Chrome para a TV). A tela vira um quadro com moldura e as fotos e vídeos passam sozinhos.

- Molduras: madeira, branca com paspatur, dourada, galeria preta, polaroid ou sem moldura.
- Ordem: do nascimento até hoje ou aleatória. Tempo de cada foto: 5 a 60 segundos. Vídeos tocam até o fim (no máximo 90 s).
- Controle remoto: `OK` abre as opções, `◀ ▶` trocam a foto, `⏯` pausa, `Voltar` fecha o menu. No celular: toque abre as opções, deslize troca a foto.
- As escolhas ficam salvas no aparelho. Para deixar um favorito pronto na TV: `/quadro?moldura=dourada&ordem=aleatoria&tempo=12`.
- A tela não apaga enquanto o quadro está aberto (Wake Lock, quando o navegador suporta).

## Configurar

Datas e nome ficam em `src/config.ts` (os valores atuais são de exemplo).

## Atalhos no Rio da vida

| Tecla | O que faz |
| --- | --- |
| Roda do mouse, arrastar, setas | andar pela linha |
| Ctrl + roda, `+` e `-` | zoom |
| `M` / `Shift+M` | próximo / anterior marco |
| `F` | modo filme |
| `Home` / `End` | início / hoje |
| Na foto aberta: setas, `L`, `Esc` | trocar, curtir, fechar |

## Etapas

1. Visual e interações com dados de exemplo (este código)
2. Sincronizar com a pasta do Google Drive
3. Login e família
4. Modo filme com música, comparar fotos, filtros por pessoa
