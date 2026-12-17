const STORAGE_KEY_CBNF = "cbnf_associados_ativos_v2";
const CIRCUNFERENCIA_ANEL = 377; // 2 * PI * 60

let listaAssociados = [];

// Referências dos elementos
const inputBaseAssociados = document.getElementById("inputBaseAssociados");
const textoSubStatus = document.getElementById("textoSubStatus");
const badgeTotal = document.getElementById("badgeTotal");
const listaEspelho = document.getElementById("listaEspelho");
const btnGirarEspelho = document.getElementById("btnGirarEspelho");
const btnIniciarSorteio = document.getElementById("btnIniciarSorteio");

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

// 1. Restaura a base salva caso a página seja aberta/atualizada na hora da Live
document.addEventListener("DOMContentLoaded", () => {
  const salvo = localStorage.getItem(STORAGE_KEY_CBNF);
  if (salvo) {
    try {
      const dados = JSON.parse(salvo);
      if (Array.isArray(dados) && dados.length > 0) {
        listaAssociados = dados;
      }
    } catch (err) {
      localStorage.removeItem(STORAGE_KEY_CBNF);
    }
  }
  atualizarInterface();
});

// 2. Clique direto no bloco "Associados Ativos CBNF" carrega a lista silenciosamente
inputBaseAssociados.addEventListener("change", (evento) => {
  const arquivo = evento.target.files[0];
  if (!arquivo) return;

  const leitor = new FileReader();
  leitor.onload = (e) => {
    const buffer = e.target.result;
    let conteudo = new TextDecoder("utf-8").decode(buffer);

    // Corrige acentuação caso a planilha venha do Excel em padrão Windows-1252
    if (conteudo.includes("\uFFFD")) {
      conteudo = new TextDecoder("windows-1252").decode(buffer);
    }

    importarLinhasAssociados(conteudo);
    inputBaseAssociados.value = "";
  };

  leitor.readAsArrayBuffer(arquivo);
});

function importarLinhasAssociados(texto) {
  const linhas = texto
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  const validos = [];

  linhas.forEach((linha, idx) => {
    const separador = linha.includes(";") ? ";" : ",";
    const partes = linha
      .split(separador)
      .map((item) => item.replace(/^["']|["']$/g, "").trim());

    const nome = partes[0] || "";
    const contato = partes[1] || "";

    // Ignora linha de título automaticamente
    if (idx === 0 && /^(nome|associado|titular|cliente)$/i.test(nome)) {
      return;
    }

    if (nome.length >= 2) {
      validos.push({ nome, contato });
    }
  });

  if (validos.length > 0) {
    listaAssociados = validos;
    localStorage.setItem(STORAGE_KEY_CBNF, JSON.stringify(listaAssociados));
    atualizarInterface();
  }
}

// 3. Atualiza o painel e monta o espelho de 5 nomes com blur no sobrenome
function atualizarInterface() {
  if (listaAssociados.length === 0) {
    textoSubStatus.textContent = "Base oficial de participantes habilitados";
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

// 4. Contagem regressiva de 5 segundos com anel animado e efeito de embaralhamento
btnIniciarSorteio.addEventListener("click", () => {
  if (listaAssociados.length === 0) return;

  viewPronto.classList.add("cnf-hidden");
  viewVencedor.classList.add("cnf-hidden");
  viewContagem.classList.remove("cnf-hidden");

  document
    .getElementById("palcoSorteio")
    .scrollIntoView({ behavior: "smooth", block: "center" });

  let restante = 5;
  numeroContagem.textContent = restante;
  anelProgresso.style.transition = "none";
  anelProgresso.style.strokeDashoffset = "0";

  // Inicia a descida fluida do anel no frame seguinte
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      anelProgresso.style.transition = "stroke-dashoffset 1s linear";
      anelProgresso.style.strokeDashoffset = String(
        CIRCUNFERENCIA_ANEL * (1 / 5),
      );
    });
  });

  // Efeito visual rápido mostrando primeiros nomes passando durante os 5s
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
      const progresso = ((6 - restante) / 5) * CIRCUNFERENCIA_ANEL;
      anelProgresso.style.strokeDashoffset = String(
        Math.min(progresso, CIRCUNFERENCIA_ANEL),
      );
    } else {
      clearInterval(relogio);
      clearInterval(giroNomes);
      revelarVencedorOficial();
    }
  }, 1000);
});

// 5. Sorteio seguro + Revelação completa + Explosão de confetes
function revelarVencedorOficial() {
  const bufferRandom = new Uint32Array(1);
  window.crypto.getRandomValues(bufferRandom);
  const indiceSorteado = bufferRandom[0] % listaAssociados.length;
  const vencedor = listaAssociados[indiceSorteado];

  viewContagem.classList.add("cnf-hidden");
  viewVencedor.classList.remove("cnf-hidden");

  nomeVencedorCompleto.textContent = vencedor.nome;
  telefoneVencedorMascarado.textContent = mascararTelefone(vencedor.contato);

  const agora = new Date();
  carimboAuditoria.textContent = `Sorteio auditado em ${agora.toLocaleDateString("pt-BR")} às ${agora.toLocaleTimeString("pt-BR")}`;

  lancarConfetesPremiacao();
}

function mascararTelefone(telefone) {
  if (!telefone) return "Associado(a) Ativo(a) CBNF";
  const numeros = telefone.replace(/\D/g, "");
  if (numeros.length < 4) return "Associado(a) Ativo(a) CBNF";

  const ultimos4 = numeros.slice(-4);
  if (numeros.length >= 10) {
    const ddd = numeros.slice(0, 2);
    return `Contato cadastrado: (${ddd}) •••••-${ultimos4}`;
  }
  return `Contato cadastrado: ••••-${ultimos4}`;
}

function lancarConfetesPremiacao() {
  if (typeof confetti !== "function") return;

  const coresFesta = ["#0a7b56", "#f59e0b", "#c81e1e", "#10b981", "#fbbf24"];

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
