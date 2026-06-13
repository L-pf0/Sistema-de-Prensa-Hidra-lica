/**
 * script.js — Prensa-H5: Sistema de Monitoramento de Pressão Hidráulica
 * Prof. Heber Castro — SENAI Desenvolvimento Web Front-End
 *
 * Implementa o fluxo Request/Response usando Fetch API com async/await,
 * tratamento de estados (Loading, Sucesso, Erro) e manipulação de DOM.
 */

// ============================================================
// 1. VARIÁVEIS GLOBAIS — Mapeamento dos elementos do HTML
// ============================================================

const displayPressao = document.getElementById('displayPressao');
const spinnerCarregamento = document.getElementById('spinnerCarregamento');
const barraProgresso = document.getElementById('barraProgresso');
const progressLabel = document.getElementById('progressLabel');
const alertaErro = document.getElementById('alertaErro');
const mensagemErro = document.getElementById('mensagemErro');
const btnSincronizar = document.getElementById('btnSincronizar');
const badgeConexao = document.getElementById('badgeConexao');
const badgeEquip = document.getElementById('badgeEquip');
const logEventos = document.getElementById('logEventos');
const relogioSistema = document.getElementById('relogioSistema');

// Configurações da prensa
const PRESSAO_MAX_BAR = 250;   // pressão máxima esperada (BAR)
const FATOR_PRESSAO = 5.5;   // multiplicador: id da API × fator = BAR
const LIMITE_ALERTA = 150;   // BAR — zona de alerta
const LIMITE_CRITICO = 200;   // BAR — zona crítica

// URL da API (Fase 2 da atividade — pode trocar para URL inválida no Teste de Falha)
const API_URL = 'https://jsonplaceholder.typicode.com/todos/1';
// Para o Teste de Falha Crítica, substitua a linha acima por:
// const API_URL = 'https://api.inexistente.com/sensor/h5';


// ============================================================
// RELÓGIO DO SISTEMA
// ============================================================

/**
 * Atualiza o relógio no cabeçalho a cada segundo.
 */
function atualizarRelogio() {
    const agora = new Date();
    const hh = String(agora.getHours()).padStart(2, '0');
    const mm = String(agora.getMinutes()).padStart(2, '0');
    const ss = String(agora.getSeconds()).padStart(2, '0');
    relogioSistema.textContent = `${hh}:${mm}:${ss}`;
}

setInterval(atualizarRelogio, 1000);
atualizarRelogio(); // executa imediatamente


// ============================================================
// LOG DE EVENTOS
// ============================================================

/**
 * Adiciona uma entrada ao painel de log.
 * @param {string} mensagem - Texto do evento
 * @param {'info'|'success'|'warning'|'error'} tipo - Categoria visual
 */
function adicionarLog(mensagem, tipo = 'info') {
    const agora = new Date();
    const hh = String(agora.getHours()).padStart(2, '0');
    const mm = String(agora.getMinutes()).padStart(2, '0');
    const ss = String(agora.getSeconds()).padStart(2, '0');

    const li = document.createElement('li');
    li.classList.add('log-item', `log-${tipo}`);
    li.innerHTML = `
    <span class="log-time">${hh}:${mm}:${ss}</span>
    <span class="log-msg">${mensagem}</span>
  `;

    // Insere no topo do log
    logEventos.insertBefore(li, logEventos.firstChild);
}


// ============================================================
// HELPERS DE INTERFACE
// ============================================================

/**
 * Retorna a zona de pressão com base no valor em BAR.
 * @param {number} pressao
 * @returns {'normal'|'alerta'|'critico'}
 */
function obterZona(pressao) {
    if (pressao >= LIMITE_CRITICO) return 'critico';
    if (pressao >= LIMITE_ALERTA) return 'alerta';
    return 'normal';
}

/**
 * Aplica as classes corretas ao display de pressão conforme a zona.
 * @param {'normal'|'alerta'|'critico'|'offline'|'loading'|'erro'} estado
 */
function aplicarEstadoDisplay(estado) {
    displayPressao.classList.remove(
        'display-offline', 'display-loading',
        'display-online', 'display-alerta',
        'display-critico', 'display-erro'
    );
    displayPressao.classList.add(`display-${estado}`);
}

/**
 * Aplica as classes ao badge de equipamento no card.
 * @param {'offline'|'online'|'alerta'|'critico'|'erro'} estado
 * @param {string} texto
 */
function atualizarBadgeEquip(estado, texto) {
    badgeEquip.classList.remove(
        'equip-offline', 'equip-online', 'equip-alerta', 'equip-critico', 'equip-erro'
    );
    badgeEquip.classList.add(`equip-${estado}`);
    badgeEquip.textContent = texto;
}

/**
 * Atualiza o badge de conexão global no cabeçalho.
 * @param {'offline'|'online'|'erro'} estado
 * @param {string} texto
 */
function atualizarBadgeConexao(estado, texto) {
    badgeConexao.classList.remove('badge-offline', 'badge-online', 'badge-erro');
    badgeConexao.classList.add(`badge-${estado}`);
    badgeConexao.innerHTML = `
    <i class="bi bi-circle-fill me-1 pulse-dot" aria-hidden="true"></i>${texto}
  `;
}

/**
 * Atualiza a barra de progresso com largura e cor da zona.
 * @param {number} pressao  — valor em BAR
 * @param {'normal'|'alerta'|'critico'} zona
 */
function atualizarBarra(pressao, zona) {
    const pct = Math.min((pressao / PRESSAO_MAX_BAR) * 100, 100).toFixed(1);

    barraProgresso.style.width = `${pct}%`;
    barraProgresso.setAttribute('aria-valuenow', pressao);

    barraProgresso.classList.remove('barra-normal', 'barra-alerta', 'barra-critico');
    barraProgresso.classList.add(`barra-${zona}`);

    progressLabel.textContent = `${pressao.toFixed(1)} BAR`;
}


// ============================================================
// 2. FUNÇÃO ASSÍNCRONA PRINCIPAL — monitorarPressao()
// ============================================================

/**
 * Busca os dados do sensor na API, processa a pressão e
 * atualiza toda a interface. Trata erros de rede e HTTP.
 */
async function monitorarPressao() {

    // ── Fase 1: PREPARAÇÃO ──────────────────────────────────────
    // Desabilita o botão para evitar cliques duplos
    btnSincronizar.disabled = true;

    // Mostra o spinner e reduz opacidade do display
    spinnerCarregamento.classList.remove('d-none');
    aplicarEstadoDisplay('loading');

    // Esconde erros anteriores
    alertaErro.classList.add('d-none');
    mensagemErro.textContent = '';

    adicionarLog('Iniciando sincronização com o sensor...', 'info');


    try {

        // ── Fase 2: A REQUISIÇÃO ─────────────────────────────────
        const resposta = await fetch(API_URL);

        // ── Fase 3: VALIDAÇÃO DO STATUS HTTP ─────────────────────
        // Se o servidor retornou 4xx ou 5xx, resposta.ok é false
        if (!resposta.ok) {
            throw new Error(
                `Servidor respondeu com status ${resposta.status} — ${resposta.statusText}`
            );
        }

        // ── Fase 4: PROCESSAMENTO DOS DADOS ──────────────────────
        const dados = await resposta.json();

        // A API retorna um campo "id" (ex: 1).
        // Simulamos a pressão multiplicando pelo fator de escala.
        const pressao = parseFloat((dados.id * FATOR_PRESSAO).toFixed(2));
        const zona = obterZona(pressao);
        const pct = Math.min((pressao / PRESSAO_MAX_BAR) * 100, 100).toFixed(1);

        // ── Fase 5: ATUALIZAÇÃO DA INTERFACE ─────────────────────

        // Valor no display digital
        displayPressao.innerHTML = `${pressao.toFixed(1)} <span class="display-unit">BAR</span>`;
        aplicarEstadoDisplay(zona === 'normal' ? 'online' : zona);

        // Barra de progresso
        atualizarBarra(pressao, zona);

        // Badge de status do equipamento
        const textosBadge = {
            normal: 'ONLINE',
            alerta: 'ALERTA',
            critico: 'CRÍTICO'
        };
        atualizarBadgeEquip(zona === 'normal' ? 'online' : zona, textosBadge[zona]);

        // Badge global de conexão
        atualizarBadgeConexao('online', 'ONLINE');

        // Log conforme a zona
        const mensagensLog = {
            normal: `Pressão normal: ${pressao.toFixed(1)} BAR (${pct}%) — Operação estável.`,
            alerta: `ATENÇÃO: Pressão em zona de alerta: ${pressao.toFixed(1)} BAR (${pct}%).`,
            critico: `CRÍTICO: Pressão acima do limite seguro: ${pressao.toFixed(1)} BAR (${pct}%)!`
        };
        const tiposLog = { normal: 'success', alerta: 'warning', critico: 'error' };
        adicionarLog(mensagensLog[zona], tiposLog[zona]);

    } catch (erro) {

        // ── Fase 6: TRATAMENTO DE ERRO (CATCH) ───────────────────
        // Exibe o alerta de falha (o "Disjuntor")
        alertaErro.classList.remove('d-none');
        mensagemErro.textContent = `Detalhe: ${erro.message}`;

        // Muda o display para OFFLINE
        displayPressao.innerHTML = `OFFLINE <span class="display-unit"></span>`;
        aplicarEstadoDisplay('erro');

        // Zera a barra de progresso
        barraProgresso.style.width = '0%';
        barraProgresso.classList.remove('barra-normal', 'barra-alerta', 'barra-critico');
        progressLabel.textContent = '— BAR';

        // Atualiza badges
        atualizarBadgeEquip('erro', 'ERRO');
        atualizarBadgeConexao('erro', 'ERRO DE REDE');

        adicionarLog(`Falha de comunicação: ${erro.message}`, 'error');

    } finally {

        // ── Fase 7: FINALIZAÇÃO (FINALLY) ─────────────────────────
        // Esconde o spinner e reativa o botão — acontece SEMPRE
        spinnerCarregamento.classList.add('d-none');
        btnSincronizar.disabled = false;

    }
}