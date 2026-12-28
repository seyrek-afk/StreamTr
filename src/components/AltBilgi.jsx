export default function AltBilgi() {
  return (
    <footer className="alt-bilgi">
      <p className="alt-bilgi-ad">VizyonRadar</p>
      {/* TMDB'nin kullanım koşulu bu cümleyi birebir ister. */}
      <p lang="en">
        This website uses TMDB and the TMDB APIs but is not endorsed, certified, or otherwise approved by TMDB.
      </p>
      <p>
        Yapım bilgileri ve puanlar: <a href="https://www.themoviedb.org/" target="_blank" rel="noreferrer">themoviedb.org</a>.
        {' '}Hangi platformda yayında olduğu: JustWatch.
      </p>
      <p>
        Bu sitede yer alan bilgiler kişisel eğitim amaçlı AI ile tasarlanmış olup ticari bir amacı yoktur.
        {' '}Özgür Seyrek, <a href="mailto:seyrek@gmail.com">seyrek@gmail.com</a>
      </p>
    </footer>
  )
}
