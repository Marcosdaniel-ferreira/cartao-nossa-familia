window.__CBNF_MOTOR_CARREGADO__ = true;

const STORAGE_KEY_CBNF = "cbnf_associados_ativos_v3";
const CIRCUNFERENCIA_ANEL = 377;

let listaAssociados = [];
let sorteioEmAndamento = false;
let timerToast = null;

// Elementos da tela
const inputBaseAssociados = document.getElementById("inputBaseAssociados");
const textoSubStatus = document.getElementById("textoSubStatus");
const badgeTotal = document.getElementById("badgeTotal");
const listaEspelho = document.getElementById("listaEspelho");
const btnGirarEspelho = document.getElementById("btnGirarEspelho");
const btnIniciarSorteio = document.getElementById("btnIniciarSorteio");
const avisoSistema = document.getElementById("avisoSistema");

const viewPronto = document.getElementById("viewPronto");
const viewContagem = document.getElementById("viewContagem");
const viewVencedor = document.getElementById("viewVencedor");

const anelProgresso = document.getElementById("anelProgresso");
const numeroContagem = document.getElementById("numeroContagem");
const nomeGirando = document.getElementById("nomeGirando");

const nomeVencedorCompleto = document.getElementById("nomeVencedorCompleto");
const telefoneVencedorMascarado = document.getElementById(
  "telefoneVencedorMascarado",
);
const carimboAuditoria = document.getElementById("carimboAuditoria");
const btnNovoSorteio = document.getElementById("btnNovoSorteio");

// 1. Funções seguras de memória (nunca travam se o navegador bloquear file://)
function lerMemoriaLocal() {
  try {
    const salvo = window.localStorage.getItem(STORAGE_KEY_CBNF);
    if (!salvo) return [];
    const dados = JSON.parse(salvo);
    return Array.isArray(dados) ? dados : [];
  } catch (e) {
    return [];
  }
}

function salvarMemoriaLocal(dados) {
  try {
    window.localStorage.setItem(STORAGE_KEY_CBNF, JSON.stringify(dados));
  } catch (e) {
    // Segue funcionando em memória RAM mesmo se o Safari bloquear localStorage local
  }
}

// 2. Buscador inteligente de caminhos de imagem (funciona na raiz ou dentro da subpasta)
function configurarImagemComFallback(idImg, idFallback, listaCaminhos) {
  const img = document.getElementById(idImg);
  const fallback = document.getElementById(idFallback);
  if (!img) return;

  let indice = 0;

  function tentarProximo() {
    indice++;
    if (indice < listaCaminhos.length) {
      img.src = listaCaminhos[indice];
    } else {
      img.style.display = "none";
      if (fallback) fallback.style.display = "flex";
    }
  }

  img.addEventListener("load", () => {
    img.style.display = "block";
    if (fallback) fallback.style.display = "none";
  });

  img.addEventListener("error", tentarProximo);

  // Caso a primeira tentativa já tenha falhado antes do JS iniciar
  if (img.complete && img.naturalWidth === 0) {
    tentarProximo();
  }
}

function exibirAviso(mensagem, tipo = "sucesso") {
  if (!avisoSistema) return;
  avisoSistema.textContent = mensagem;
  avisoSistema.className = `cnf-toast ${tipo}`;
  clearTimeout(timerToast);
  timerToast = setTimeout(() => {
    avisoSistema.classList.add("cnf-hidden");
  }, 4000);
}

// 3. Inicialização da página
document.addEventListener("DOMContentLoaded", () => {
  configurarImagemComFallback("imgBannerNatal", "bannerFallback", [
    "../assets/images/banner-natal-1.jpg",
    "assets/images/banner-natal-1.jpg",
    "banner-natal-1.jpg",
    "../assets/img/banner-natal-1.jpg",
    "../assets/banner-natal-1.jpg",
    "banner-natal.png",
    "banner-natal.jpg",
  ]);

  configurarImagemComFallback("imgLogoCartao", "logoFallback", [
    "../assets/images/logo.png",
    "assets/images/logo.png",
    "../assets/img/logo.png",
    "../assets/logo.png",
    "logo.png",
  ]);

  configurarImagemComFallback("imgSeloPremiado", "seloFallback", [
    "selo-cartao-premiado.png",
    "../assets/images/selo-cartao-premiado.png",
    "assets/images/selo-cartao-premiado.png",
  ]);

  const recuperados = lerMemoriaLocal();
  if (recuperados.length > 0) {
    listaAssociados = recuperados;
  }
  atualizarInterface();
});

// 4. Motor de Importação robusto (Windows, Mac \r, UTF-8, ANSI, UTF-16 e Excel .xlsx)
inputBaseAssociados.addEventListener("change", (evento) => {
  const arquivo = evento.target.files && evento.target.files[0];
  if (!arquivo) return;

  const leitor = new FileReader();

  leitor.onerror = () => {
    exibirAviso("Não foi possível ler o arquivo selecionado.", "erro");
    inputBaseAssociados.value = "";
  };

  leitor.onload = (e) => {
    try {
      const buffer = e.target.result;
      const bytes = new Uint8Array(buffer);

      // Detecta se o arquivo é planilha Excel (.xlsx ou .xls binário)
      const ehZipXlsx =
        bytes.length > 4 && bytes[0] === 0x50 && bytes[1] === 0x4b;
      const ehXlsAntigo =
        bytes.length > 4 && bytes[0] === 0xd0 && bytes[1] === 0xcf;

      if (ehZipXlsx || ehXlsAntigo) {
        if (typeof XLSX !== "undefined") {
          const wb = XLSX.read(bytes, { type: "array" });
          const primeiraAba = wb.Sheets[wb.SheetNames[0]];
          const matriz = XLSX.utils.sheet_to_json(primeiraAba, {
            header: 1,
            defval: "",
          });
          finalizarImportacaoMatriz(matriz);
        } else {
          exibirAviso(
            "Planilha Excel detectada. Exporte no formato CSV para carregar.",
            "erro",
          );
        }
        inputBaseAssociados.value = "";
        return;
      }

      // Decodifica texto (UTF-16, UTF-8 ou Windows-1252 / Excel BR)
      let texto = decodificarTexto(buffer, bytes);
      processarTextoCSV(texto);
    } catch (erro) {
      exibirAviso(
        "Formato de lista não reconhecido. Verifique as colunas.",
        "erro",
      );
    }

    inputBaseAssociados.value = "";
  };

  leitor.readAsArrayBuffer(arquivo);
});

function decodificarTexto(buffer, bytes) {
  let texto = "";

  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    texto = new TextDecoder("utf-16le").decode(buffer);
  } else if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    texto = new TextDecoder("utf-16be").decode(buffer);
  } else {
    texto = new TextDecoder("utf-8").decode(buffer);
    if (texto.includes("\uFFFD")) {
      try {
        texto = new TextDecoder("windows-1252").decode(buffer);
      } catch (e) {
        texto = new TextDecoder("iso-8859-1").decode(buffer);
      }
    }
  }

  return texto.replace(/^\uFEFF/, "").replace(/\x00/g, "");
}

function detectarSeparador(linhas) {
  const candidatos = [";", ",", "\t", "|"];
  let melhor = ";";
  let maiorContagem = 0;

  const amostra = linhas.slice(0, 5);
  candidatos.forEach((sep) => {
    let total = 0;
    amostra.forEach((linha) => {
      let dentroAspas = false;
      for (let i = 0; i < linha.length; i++) {
        if (linha[i] === '"') dentroAspas = !dentroAspas;
        else if (!dentroAspas && linha[i] === sep) total++;
      }
    });
    if (total > maiorContagem) {
      maiorContagem = total;
      melhor = sep;
    }
  });

  return melhor;
}

function dividirLinhaCSV(linha, separador) {
  const colunas = [];
  let atual = "";
  let dentroAspas = false;

  for (let i = 0; i < linha.length; i++) {
    const ch = linha[i];
    if (ch === '"') {
      if (dentroAspas && linha[i + 1] === '"') {
        atual += '"';
        i++;
      } else {
        dentroAspas = !dentroAspas;
      }
    } else if (ch === separador && !dentroAspas) {
      colunas.push(atual.trim());
      atual = "";
    } else {
      atual += ch;
    }
  }
  colunas.push(atual.trim());
  return colunas.map((c) => c.replace(/^['"]|['"]$/g, "").trim());
}

function processarTextoCSV(texto) {
  // Suporta Windows (\r\n), Linux (\n) e Mac Excel (\r)
  const linhas = texto
    .split(/\r\n|\n|\r/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !/^sep=.$/i.test(l));

  if (linhas.length === 0) {
    exibirAviso("A lista selecionada está vazia.", "erro");
    return;
  }

  const separador = detectarSeparador(linhas);
  const matriz = linhas.map((linha) => dividirLinhaCSV(linha, separador));
  finalizarImportacaoMatriz(matriz);
}

function finalizarImportacaoMatriz(matriz) {
  const validos = [];

  matriz.forEach((colunas, idx) => {
    if (!Array.isArray(colunas) || colunas.length === 0) return;

    let col0 = String(colunas[0] ?? "").trim();
    let col1 = String(colunas[1] ?? "").trim();
    let col2 = String(colunas[2] ?? "").trim();

    // Ignora linha de cabeçalho
    if (
      idx === 0 &&
      /^(nome|nome completo|associado|titular|cliente|id|c[oó]digo|matr[ií]cula)$/i.test(
        col0,
      )
    ) {
      return;
    }

    let nome = col0;
    let contato = col1;

    // Caso a 1ª coluna seja apenas número de ID/linha e o nome esteja na 2ª coluna
    if (
      (!/[A-Za-zÀ-ÿ]/.test(col0) || /^\d+$/.test(col0)) &&
      /[A-Za-zÀ-ÿ]{2,}/.test(col1)
    ) {
      nome = col1;
      contato = col2;
    }

    if (nome.length >= 2 && /[A-Za-zÀ-ÿ]/.test(nome)) {
      validos.push({ nome, contato });
    }
  });

  if (validos.length === 0) {
    exibirAviso("Nenhum associado válido encontrado na 1ª coluna.", "erro");
    return;
  }

  listaAssociados = validos;
  atualizarInterface();
  salvarMemoriaLocal(listaAssociados);
  exibirAviso(
    `✓ Base sincronizada: ${validos.length.toLocaleString("pt-BR")} associados ativos`,
    "sucesso",
  );
}

// 5. Atualização da tela e Espelho de 5 nomes com blur no sobrenome
function atualizarInterface() {
  if (listaAssociados.length === 0) {
    textoSubStatus.textContent = "Base oficial verificada para o sorteio";
    badgeTotal.textContent = "Aguardando";
    btnGirarEspelho.style.display = "none";
    listaEspelho.innerHTML = `
      <div class="cnf-empty-mirror">
        Associados Ativos CBNF prontos para validação oficial.
      </div>
    `;
    btnIniciarSorteio.disabled = true;
    return;
  }

  textoSubStatus.textContent = "Participantes verificados e habilitados";
  badgeTotal.textContent = `${listaAssociados.length.toLocaleString("pt-BR")} ativos`;
  btnGirarEspelho.style.display = "inline-flex";
  btnIniciarSorteio.disabled = false;

  montarEspelhoCincoNomes();
}

function montarEspelhoCincoNomes() {
  if (listaAssociados.length === 0) return;

  const copia = [...listaAssociados];
  embaralharArray(copia);
  const cincoNomes = copia.slice(0, 5);

  listaEspelho.innerHTML = "";

  cincoNomes.forEach((associado, index) => {
    const palavras = associado.nome.trim().split(/\s+/);
    const primeiroNome = palavras[0];
    const sobrenomeOculto =
      palavras.length > 1 ? palavras.slice(1).join(" ") : "Associado CBNF";
    const inicial = primeiroNome.charAt(0).toUpperCase();

    const linha = document.createElement("div");
    linha.className = "cnf-member-row";
    linha.style.animationDelay = `${index * 0.05}s`;

    const esquerda = document.createElement("div");
    esquerda.className = "cnf-member-left";

    const avatar = document.createElement("div");
    avatar.className = "cnf-avatar";
    avatar.textContent = inicial;

    const blocoNome = document.createElement("div");
    blocoNome.className = "cnf-name-wrap";

    const spanPrimeiro = document.createElement("span");
    spanPrimeiro.className = "cnf-first-name";
    spanPrimeiro.textContent = primeiroNome;

    const spanBlur = document.createElement("span");
    spanBlur.className = "cnf-blurred-surname";
    spanBlur.textContent = sobrenomeOculto;

    blocoNome.appendChild(spanPrimeiro);
    blocoNome.appendChild(spanBlur);

    esquerda.appendChild(avatar);
    esquerda.appendChild(blocoNome);

    const seloAtivo = document.createElement("span");
    seloAtivo.className = "cnf-verified-tag";
    seloAtivo.textContent = "Ativo CBNF";

    linha.appendChild(esquerda);
    linha.appendChild(seloAtivo);
    listaEspelho.appendChild(linha);
  });
}

btnGirarEspelho.addEventListener("click", montarEspelhoCincoNomes);

// 6. Contagem regressiva de 5 segundos + Revelação do vencedor
btnIniciarSorteio.addEventListener("click", () => {
  if (listaAssociados.length === 0 || sorteioEmAndamento) return;
  sorteioEmAndamento = true;

  viewPronto.classList.add("cnf-hidden");
  viewVencedor.classList.add("cnf-hidden");
  viewContagem.classList.remove("cnf-hidden");

  document
    .getElementById("palcoSorteio")
    .scrollIntoView({ behavior: "smooth", block: "center" });

  let restante = 5;
  numeroContagem.textContent = restante;

  // Animação contínua de 5s no anel SVG
  anelProgresso.style.transition = "none";
  anelProgresso.style.strokeDashoffset = "0";
  void anelProgresso.getBoundingClientRect();
  anelProgresso.style.transition = "stroke-dashoffset 5s linear";
  anelProgresso.style.strokeDashoffset = String(CIRCUNFERENCIA_ANEL);

  const giroNomes = setInterval(() => {
    const aleatorio =
      listaAssociados[Math.floor(Math.random() * listaAssociados.length)];
    const primeiro = aleatorio.nome.trim().split(/\s+/)[0];
    nomeGirando.textContent = `Verificando: ${primeiro} •••••••`;
  }, 130);

  const relogio = setInterval(() => {
    restante--;
    if (restante > 0) {
      numeroContagem.textContent = restante;
    } else {
      clearInterval(relogio);
      clearInterval(giroNomes);
      revelarVencedorOficial();
    }
  }, 1000);
});

function obterIndiceAleatorioSeguro(total) {
  if (window.crypto && typeof window.crypto.getRandomValues === "function") {
    const arr = new Uint32Array(1);
    window.crypto.getRandomValues(arr);
    return arr[0] % total;
  }
  return Math.floor(Math.random() * total);
}

function revelarVencedorOficial() {
  const indiceSorteado = obterIndiceAleatorioSeguro(listaAssociados.length);
  const vencedor = listaAssociados[indiceSorteado];

  viewContagem.classList.add("cnf-hidden");
  viewVencedor.classList.remove("cnf-hidden");

  nomeVencedorCompleto.textContent = vencedor.nome;
  telefoneVencedorMascarado.textContent = mascararTelefone(vencedor.contato);

  const agora = new Date();
  carimboAuditoria.textContent = `Sorteio auditado em ${agora.toLocaleDateString("pt-BR")} às ${agora.toLocaleTimeString("pt-BR")}`;

  sorteioEmAndamento = false;
  lancarConfetesPremiacao();
}

function mascararTelefone(telefone) {
  if (!telefone) return "Associado(a) Ativo(a) CBNF";
  const numeros = String(telefone).replace(/\D/g, "");
  if (numeros.length < 4) return "Associado(a) Ativo(a) CBNF";

  const ultimos4 = numeros.slice(-4);
  if (numeros.length >= 10) {
    const ddd = numeros.slice(0, 2);
    return `Contato cadastrado: (${ddd}) •••••-${ultimos4}`;
  }
  return `Contato cadastrado: ••••-${ultimos4}`;
}

function lancarConfetesPremiacao() {
  const coresFesta = ["#0a7b56", "#f59e0b", "#c81e1e", "#10b981", "#fbbf24"];

  if (typeof confetti === "function") {
    confetti({
      particleCount: 130,
      spread: 80,
      origin: { y: 0.58 },
      colors: coresFesta,
    });
    setTimeout(() => {
      confetti({
        particleCount: 75,
        angle: 60,
        spread: 55,
        origin: { x: 0, y: 0.65 },
        colors: coresFesta,
      });
      confetti({
        particleCount: 75,
        angle: 120,
        spread: 55,
        origin: { x: 1, y: 0.65 },
        colors: coresFesta,
      });
    }, 260);
    return;
  }

  // Fallback nativo caso a internet oscile na hora da live
  dispararConfeteNativo(coresFesta);
}

function dispararConfeteNativo(cores) {
  const canvas = document.createElement("canvas");
  canvas.style.cssText =
    "position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:9999;";
  document.body.appendChild(canvas);
  const ctx = canvas.getContext("2d");
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;

  const particulas = Array.from({ length: 110 }, () => ({
    x: canvas.width / 2,
    y: canvas.height * 0.55,
    vx: (Math.random() - 0.5) * 16,
    vy: Math.random() * -16 - 4,
    tam: Math.random() * 7 + 4,
    cor: cores[Math.floor(Math.random() * cores.length)],
    rot: Math.random() * Math.PI,
  }));

  let quadros = 0;
  function animar() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    particulas.forEach((p) => {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.42;
      p.rot += 0.1;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.cor;
      ctx.fillRect(-p.tam / 2, -p.tam / 2, p.tam, p.tam);
      ctx.restore();
    });
    quadros++;
    if (quadros < 110) requestAnimationFrame(animar);
    else canvas.remove();
  }
  requestAnimationFrame(animar);
}

btnNovoSorteio.addEventListener("click", () => {
  viewVencedor.classList.add("cnf-hidden");
  viewPronto.classList.remove("cnf-hidden");
  montarEspelhoCincoNomes();
});

function embaralharArray(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
}
