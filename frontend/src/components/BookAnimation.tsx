import "../styles/BookAnimation.css";

// Komponen animasi buku 3D EduMind AI
function BookAnimation() {
  return (
    <div className="book-animation">
      {/* Cahaya utama di belakang buku */}
      <div className="book-glow" />
      <div className="book-aura" />

      {/* Lingkaran hologram */}
      <div className="hologram-ring ring-one" />
      <div className="hologram-ring ring-two" />

      {/* Partikel bercahaya */}
      <div className="book-particles">
        <span>✦</span>
        <span>✧</span>
        <span>+</span>
        <span>✦</span>
        <span>·</span>
        <span>✧</span>
      </div>

      {/* Hologram pengetahuan */}
      <div className="knowledge-symbol symbol-one">AI</div>
      <div className="knowledge-symbol symbol-two">∑</div>
      <div className="knowledge-symbol symbol-three">⌘</div>
      <div className="knowledge-symbol symbol-four">✧</div>

      {/* Area perspektif buku */}
      <div className="book-scene">
        <div className="book-model">
          {/* Sampul belakang */}
          <div className="hardcover hardcover-back" />

          {/* Ketebalan halaman */}
          <div className="book-block">
            <div className="paper-edge edge-left" />
            <div className="paper-edge edge-right" />
            <div className="paper-edge edge-bottom" />
          </div>

          {/* Halaman dasar kiri */}
          <div className="real-page left-page">
            <div className="page-decoration">
              <span className="page-heading">THE WORLD OF AI</span>
              <span className="page-rule" />
              <span className="page-text" />
              <span className="page-text short" />
              <span className="page-text" />
              <span className="page-text medium" />
              <span className="page-text" />
              <div className="page-diagram">✦</div>
            </div>
          </div>

          {/* Halaman dasar kanan */}
          <div className="real-page right-page">
            <div className="page-decoration">
              <span className="page-heading">EXPLORE KNOWLEDGE</span>
              <span className="page-rule" />
              <span className="page-text" />
              <span className="page-text medium" />
              <span className="page-text" />
              <span className="page-text short" />
              <div className="page-diagram">AI</div>
            </div>
          </div>

          {/* Halaman yang membalik */}
          <div className="turning-page turn-one">
            <div className="turning-page-front">
              <span>DISCOVER</span>
              <div className="turning-lines" />
            </div>
            <div className="turning-page-back">
              <span>LEARN</span>
              <div className="turning-lines" />
            </div>
          </div>

          <div className="turning-page turn-two">
            <div className="turning-page-front">
              <span>INNOVATE</span>
              <div className="turning-lines" />
            </div>
            <div className="turning-page-back">
              <span>CREATE</span>
              <div className="turning-lines" />
            </div>
          </div>

          {/* Sampul depan dengan efek membuka */}
          <div className="hardcover hardcover-front">
            <div className="cover-design">
              <div className="cover-emblem">E</div>
              <span className="cover-name">EDUMIND AI</span>
              <span className="cover-tagline">THE FUTURE OF LEARNING</span>
            </div>
          </div>

          {/* Punggung buku */}
          <div className="book-spine" />
        </div>
      </div>

      {/* Bayangan dan cahaya di bawah buku */}
      <div className="book-shadow" />
      <div className="book-floor-glow" />

      {/* Caption */}
      <div className="book-caption">
        <span />
        <p>EXPLORE THE WORLD OF KNOWLEDGE</p>
        <span />
      </div>
    </div>
  );
}

export default BookAnimation;
