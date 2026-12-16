# Linha do tempo do Dante

Site da família com a história do Dante, do primeiro ultrassom até hoje.

- **Computador:** Rio da vida, uma linha horizontal com polaroids que balançam, inclinam em 3D e abrem em tela cheia.
- **Celular:** Álbum de capítulos por idade, com modo histórias.
- **Fotos:** vêm de uma pasta do Google Drive, lida direto no navegador depois do login com Google. Sem pasta conectada, o app mostra os momentos de exemplo de `src/lib/sample.ts`. Passo a passo: [docs/CONECTAR-DRIVE.md](docs/CONECTAR-DRIVE.md).
- **Online:** https://mu1t4tr3t4.github.io/line-of-life/ (GitHub Pages, publicado a cada push na `main`).

## Rodar

```bash
npm install
npm run dev
```

Abra http://localhost:3000. Para forçar um modo: `?modo=rio` ou `?modo=album`.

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
