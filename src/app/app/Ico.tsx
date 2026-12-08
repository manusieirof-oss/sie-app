// LOS ICONOS DE LA APP (public/app-iconos/*.png): dibujados para el centro, en vez de emojis.
// Miden lo que la letra de donde estén (1.25 em), así encajan donde antes iba el emoji.
export default function Ico({ n, alt = '' }: { n: string, alt?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={`/app-iconos/${n}.png`} alt={alt} className="capp-ico" draggable={false}/>
}
