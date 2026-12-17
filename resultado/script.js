(function iniciarMotorCBNF() {
  if (window.__CBNF_MOTOR_V4__) return;
  window.__CBNF_MOTOR_V4__ = true;

  const STORAGE_KEY_CBNF = "cbnf_associados_ativos_v4";
  const CIRCUNFERENCIA_ANEL = 377;
  const PREPOSICOES = new Set(["da", "de", "do", "das", "dos", "e"]);

  let listaAssociados = [];
  let sorteioEmAndamento = false;
  let timerToast = null;

  function boot() {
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

    const nomeVencedorCompleto = document.getElementById(
      "nomeVencedorCompleto",
    );
    const telefoneVencedorMascarado = document.getElementById(
      "telefoneVencedorMascarado",
    );
    const carimboAuditoria = document.getElementById("carimboAuditoria");
    const btnNovoSorteio = document.getElementById("btnNovoSorteio");

    if (!inputBaseAssociados) return;

    // 1. Padroniza nomes em CAIXA ALTA da planilha para visual limpo (ex: ELZA VITA -> Elza Vita)
    function padronizarNome(nomeBruto) {
      return nomeBruto
        .trim()
        .toLowerCase()
        .split(/\s+/)
        .map((palavra, idx) => {
          if (idx > 0 && PREPOSICOES.has(palavra)) return palavra;
          return palavra.charAt(0).toUpperCase() + palavra.slice(1);
        })
        .join(" ");
    }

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
      } catch (e) {}
    }

    function exibirAviso(mensagem, tipo) {
      if (!avisoSistema) return;
      avisoSistema.textContent = mensagem;
      avisoSistema.className = "cnf-toast " + (tipo || "sucesso");
      clearTimeout(timerToast);
      timerToast = setTimeout(() => {
        avisoSistema.classList.add("cnf-hidden");
      }, 4500);
    }

    // 2. Testa caminhos absolutos (no servidor) e relativos (no VS Code local)
    function configurarImagem(idImg, idFallback, caminhos) {
      const img = document.getElementById(idImg);
      const fallback = document.getElementById(idFallback);
      if (!img) return;

      let idx = 0;
      img.onload = function () {
        img.style.display = "block";
        if (fallback) fallback.style.display = "none";
      };
      img.onerror = function () {
        idx++;
        if (idx < caminhos.length) {
          img.src = caminhos[idx];
        } else {
          img.style.display = "none";
          if (fallback) fallback.style.display = "flex";
        }
      };
      img.src = caminhos[0];
    }

    configurarImagem("imgBannerNatal", "bannerFallback", [
      "/assets/images/banner-natal-1.jpg",
      "../assets/images/banner-natal-1.jpg",
      "./banner-natal-1.jpg",
      "/resultados/banner-natal-1.jpg",
      "./banner-natal.png",
    ]);

    configurarImagem("imgLogoCartao", "logoFallback", [
      "/assets/images/logo.png",
      "../assets/images/logo.png",
      "/assets/img/logo.png",
      "../assets/img/logo.png",
      "./logo.png",
    ]);

    configurarImagem("imgSeloPremiado", "seloFallback", [
      "/resultados/selo-cartao-premiado.png",
      "./selo-cartao-premiado.png",
      "/assets/images/selo-cartao-premiado.png",
      "../assets/images/selo-cartao-premiado.png",
    ]);

    // 3. Limpa o valor antes do clique para permitir reimportar o mesmo arquivo quantas vezes quiser
    inputBaseAssociados.addEventListener("click", function () {
      this.value = "";
    });

    inputBaseAssociados.addEventListener("change", function (evento) {
      const arquivo = evento.target.files && evento.target.files[0];
      if (!arquivo) return;

      badgeTotal.textContent = "Lendo...";

      const leitor = new FileReader();
      leitor.onerror = function () {
        badgeTotal.textContent = "Aguardando";
        exibirAviso("Erro ao abrir o documento selecionado.", "erro");
      };

      leitor.onload = function (e) {
        try {
          const buffer = e.target.result;
          let texto = new TextDecoder("utf-8").decode(buffer);
          if (texto.indexOf("\uFFFD") !== -1) {
            texto = new TextDecoder("windows-1252").decode(buffer);
          }
          texto = texto.replace(/^\uFEFF/, "");
          processarCSV(texto);
        } catch (err) {
          badgeTotal.textContent = "Aguardando";
          exibirAviso("Não foi possível processar a lista.", "erro");
        }
      };

      leitor.readAsArrayBuffer(arquivo);
    });

    function processarCSV(texto) {
      const linhas = texto
        .split(/\r\n|\n|\r/)
        .map((l) => l.trim())
        .filter((l) => l.length > 0 && !/^sep=.$/i.test(l));

      if (linhas.length === 0) {
        badgeTotal.textContent = "Aguardando";
        exibirAviso("O arquivo selecionado está vazio.", "erro");
        return;
      }

      // Detecta vírgula (como no seu associados_ativos.csv) ou ponto-e-vírgula
      const primeiraLinha = linhas[0];
      const qtdPontoVirgula = (primeiraLinha.match(/;/g) || []).length;
      const qtdVirgula = (primeiraLinha.match(/,/g) || []).length;
      const separador = qtdPontoVirgula > qtdVirgula ? ";" : ",";

      const validos = [];

      linhas.forEach((linha, index) => {
        const partes = linha
          .split(separador)
          .map((c) => c.replace(/^["']|["']$/g, "").trim());
        const colNome = partes[0] || "";
        const colContato = partes[1] || "";

        // Ignora o cabeçalho "cliente,contato celular" automaticamente
        if (
          index === 0 &&
          /^(cliente|nome|nome completo|associado|titular)$/i.test(colNome)
        ) {
          return;
        }

        if (colNome.length >= 2) {
          validos.push({
            nome: padronizarNome(colNome),
            contato: colContato,
          });
        }
      });

      if (validos.length === 0) {
        badgeTotal.textContent = "Aguardando";
        exibirAviso("Nenhum associado encontrado na primeira coluna.", "erro");
        return;
      }

      listaAssociados = validos;
      salvarMemoriaLocal(listaAssociados);
      atualizarInterface();
      exibirAviso(
        "✓ Base sincronizada: " +
          validos.length.toLocaleString("pt-BR") +
          " associados ativos",
        "sucesso",
      );
    }

    function atualizarInterface() {
      if (listaAssociados.length === 0) {
        textoSubStatus.textContent = "Base oficial verificada para o sorteio";
        badgeTotal.textContent = "Aguardando";
        btnGirarEspelho.style.display = "none";
        listaEspelho.innerHTML =
          '<div class="cnf-empty-mirror">Associados Ativos CBNF prontos para validação oficial.</div>';
        btnIniciarSorteio.disabled = true;
        return;
      }

      textoSubStatus.textContent = "Participantes verificados e habilitados";
      badgeTotal.textContent =
        listaAssociados.length.toLocaleString("pt-BR") + " ativos";
      btnGirarEspelho.style.display = "inline-flex";
      btnIniciarSorteio.disabled = false;

      montarEspelhoCincoNomes();
    }

    function montarEspelhoCincoNomes() {
      if (listaAssociados.length === 0) return;

      const copia = listaAssociados.slice();
      for (let i = copia.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const temp = copia[i];
        copia[i] = copia[j];
        copia[j] = temp;
      }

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
        linha.style.animationDelay = index * 0.05 + "s";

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

    // 4. Motor de sorteio de 5 segundos + explosão de confetes
    btnIniciarSorteio.addEventListener("click", function () {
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

      anelProgresso.style.transition = "none";
      anelProgresso.style.strokeDashoffset = "0";
      void anelProgresso.getBoundingClientRect();
      anelProgresso.style.transition = "stroke-dashoffset 5s linear";
      anelProgresso.style.strokeDashoffset = String(CIRCUNFERENCIA_ANEL);

      const giroNomes = setInterval(function () {
        const aleatorio =
          listaAssociados[Math.floor(Math.random() * listaAssociados.length)];
        const primeiro = aleatorio.nome.trim().split(/\s+/)[0];
        nomeGirando.textContent = "Verificando: " + primeiro + " •••••••";
      }, 130);

      const relogio = setInterval(function () {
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

    function revelarVencedorOficial() {
      let indiceSorteado = Math.floor(Math.random() * listaAssociados.length);
      if (
        window.crypto &&
        typeof window.crypto.getRandomValues === "function"
      ) {
        const arr = new Uint32Array(1);
        window.crypto.getRandomValues(arr);
        indiceSorteado = arr[0] % listaAssociados.length;
      }

      const vencedor = listaAssociados[indiceSorteado];

      viewContagem.classList.add("cnf-hidden");
      viewVencedor.classList.remove("cnf-hidden");

      nomeVencedorCompleto.textContent = vencedor.nome;
      telefoneVencedorMascarado.textContent = mascararTelefone(
        vencedor.contato,
      );

      const agora = new Date();
      carimboAuditoria.textContent =
        "Sorteio auditado em " +
        agora.toLocaleDateString("pt-BR") +
        " às " +
        agora.toLocaleTimeString("pt-BR");

      sorteioEmAndamento = false;
      lancarConfetes();
    }

    function mascararTelefone(telefone) {
      if (!telefone) return "Associado(a) Ativo(a) CBNF";
      const numeros = String(telefone).replace(/\D/g, "");
      if (numeros.length < 4) return "Associado(a) Ativo(a) CBNF";
      const ultimos4 = numeros.slice(-4);
      if (numeros.length >= 10) {
        return (
          "Contato cadastrado: (" + numeros.slice(0, 2) + ") •••••-" + ultimos4
        );
      }
      return "Contato cadastrado: ••••-" + ultimos4;
    }

    function lancarConfetes() {
      const cores = ["#0a7b56", "#f59e0b", "#c81e1e", "#10b981", "#fbbf24"];
      if (typeof confetti === "function") {
        confetti({
          particleCount: 130,
          spread: 80,
          origin: { y: 0.58 },
          colors: cores,
        });
        setTimeout(function () {
          confetti({
            particleCount: 75,
            angle: 60,
            spread: 55,
            origin: { x: 0, y: 0.65 },
            colors: cores,
          });
          confetti({
            particleCount: 75,
            angle: 120,
            spread: 55,
            origin: { x: 1, y: 0.65 },
            colors: cores,
          });
        }, 260);
      }
    }

    btnNovoSorteio.addEventListener("click", function () {
      viewVencedor.classList.add("cnf-hidden");
      viewPronto.classList.remove("cnf-hidden");
      montarEspelhoCincoNomes();
    });

    const recuperados = lerMemoriaLocal();
    if (recuperados.length > 0) {
      listaAssociados = recuperados;
    }
    atualizarInterface();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
