import type { Metadata } from "next";
import { PhotoFrame } from "@/components/PhotoFrame";
import { CHILD } from "@/config";
import { sampleMoments } from "@/lib/sample";
import "./quadro.css";

export const metadata: Metadata = {
  title: `Porta-retrato · ${CHILD.name}`,
};

/**
 * Modo porta-retrato: tela cheia para Smart TV, tablet ou celular parado.
 * Quando a leitura do Google Drive (etapa 2) entrar, troque sampleMoments por getMoments().
 */
export default function Quadro() {
  return <PhotoFrame moments={sampleMoments} />;
}
