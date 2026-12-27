"""Teste no navegador. Requer Python, playwright e 'playwright install chromium'."""
import calendar
from urllib.parse import urlparse, parse_qs
import os
import threading
import unittest
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

SITE = Path(__file__).resolve().parents[2] / "site"


class Servidor(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


class Formulario(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.servidor = ThreadingHTTPServer(("127.0.0.1", 0), partial(Servidor, directory=SITE))
        threading.Thread(target=cls.servidor.serve_forever, daemon=True).start()
        cls.playwright = sync_playwright().start()
        cls.browser = cls.playwright.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))

    @classmethod
    def tearDownClass(cls):
        cls.browser.close()
        cls.playwright.stop()
        cls.servidor.shutdown()
        cls.servidor.server_close()

    def setUp(self):
        self.page = self.browser.new_page(viewport={"width": 390, "height": 844}, locale="pt-BR")
        self.addCleanup(self.page.close)
        self.pedidos = []
        self.respostas = [202]
        self.page.route("**/.netlify/functions/pedidos", self.ponte)
        self.page.route("**/.netlify/functions/disponibilidade?**", self.calendario)
        self.page.goto(f"http://127.0.0.1:{self.servidor.server_port}/")

    def ponte(self, route):
        if route.request.method == "GET":
            return route.fulfill(json=[
                {"id": "3", "nome": "Futebol de sabão", "descricao": "8 × 4 m", "permite_quantidade": True},
                {"id": "4", "nome": "Castelinho", "descricao": "Padrão", "permite_quantidade": False},
            ])
        self.pedidos.append(route.request.post_data_json)
        status = self.respostas.pop(0)
        protocolo = "LY-" + self.pedidos[-1]["chave_criacao"].replace("-", "")[:12].upper()
        if status == "sem-protocolo":
            return route.fulfill(status=202, json={"mensagem": "Pedido recebido para análise."})
        if status == "outro-pedido":
            return route.fulfill(status=202, json={"protocolo": "LY-111111111111"})
        if status == "perdeu-resposta":
            return route.abort()
        if status == 422:
            return route.fulfill(status=422, json={"codigo": "REVER_FORMULARIO"})
        route.fulfill(status=status, json={"protocolo": protocolo} if status == 202 else {"erro": "Tente de novo"})

    def test_icones_do_site(self):
        ico = self.page.locator('head link[rel="icon"][type="image/x-icon"]')
        self.assertEqual(ico.get_attribute("href"), "/favicon.ico")
        resposta = self.page.request.get(ico.evaluate("link => link.href"))
        self.assertEqual(resposta.status, 200)
        self.assertEqual(resposta.body()[:4], b"\x00\x00\x01\x00")
        for seletor, tamanho in [('link[rel="icon"][type="image/png"]', 96), ('link[rel="apple-touch-icon"]', 180)]:
            link = self.page.locator("head " + seletor)
            self.assertEqual(link.get_attribute("sizes"), f"{tamanho}x{tamanho}")
            dimensoes = link.evaluate("""async link => {
                const img = new Image();
                img.src = link.href;
                await img.decode();
                return [img.naturalWidth, img.naturalHeight];
            }""")
            self.assertEqual(dimensoes, [tamanho, tamanho])

    def calendario(self, route):
        q = parse_qs(urlparse(route.request.url).query)
        mes = q["mes"][0]
        ano, numero_mes = map(int, mes.split("-"))
        quantidade = calendar.monthrange(ano, numero_mes)[1]
        dias = [{"dia": f"{mes}-{n:02}", "livre": n != 17 or q["inicio"][0] == "16:00"} for n in range(1, quantidade + 1)]
        horarios = [{"inicio": "16:00", "fim": "20:00", "diaFim": q["dia"][0], "livre": True}] if "dia" in q else []
        route.fulfill(json={"dias": dias, "horarios": horarios})

    def test_horario_ocupado_bloqueia_e_alternativa_libera(self):
        self.page.get_by_role("link", name="Consultar datas de Futebol de sabão · 8 × 4 m").click()
        expect(self.page.locator("#linhas-pedido select")).to_have_value("3")
        self.campo("dia").fill("2090-12-17")
        expect(self.page.locator("#resumo-cal")).to_contain_text("Ocupado nesse intervalo")
        expect(self.page.locator("#enviar-pedido")).to_be_disabled()
        expect(self.page.get_by_role("button", name="17/12/2090, ocupado")).to_be_visible()
        self.page.locator("#cal-horarios").select_option("16:00")
        expect(self.page.locator("#enviar-pedido")).to_be_enabled()
        expect(self.campo("inicio")).to_have_value("16:00")
        expect(self.campo("fim")).to_have_value("20:00")
        self.page.get_by_role("button", name="Próximo mês").click()
        self.page.get_by_role("button", name="01/01/2091, disponível").click()
        expect(self.campo("dia")).to_have_value("2091-01-01")
        expect(self.page.locator("#enviar-pedido")).to_be_enabled()
        self.page.route("**/.netlify/functions/disponibilidade?**", lambda r: r.fulfill(status=503))
        self.page.locator("#linhas-pedido input").fill("2")
        expect(self.page.locator("#cal-repetir")).to_be_visible()
        expect(self.page.locator("#enviar-pedido")).to_be_disabled()
        self.assertEqual(self.pedidos, [])

    def campo(self, nome):
        return self.page.locator(f'[name="{nome}"]')

    def test_atalho_whatsapp_abre_conversa_sem_formulario(self):
        atalho = self.page.get_by_role("link", name="Pedir orçamento pelo WhatsApp")
        expect(atalho).to_be_visible()
        self.page.locator("footer").scroll_into_view_if_needed()
        expect(atalho).to_be_in_viewport()
        # Intercepta a navegação para conferir o destino sem contatar a dona.
        self.page.context.route("https://wa.me/**", lambda rota: rota.fulfill(body="Conversa"))
        with self.page.expect_popup() as popup:
            atalho.click()
        popup.value.wait_for_load_state()
        destino = urlparse(popup.value.url)
        self.assertEqual((destino.hostname, destino.path), ("wa.me", "/5511988681520"))
        self.assertEqual(parse_qs(destino.query)["text"], ["Olá! Gostaria de fazer um orçamento sem compromisso."])
        self.assertEqual(self.pedidos, [])

    def test_catalogo_e_layout(self):
        page = self.page
        expect(page.locator("#inicio").get_by_role("link", name="Orçamento sem compromisso")).to_be_visible()
        expect(page.get_by_role("heading", name="Orçamento sem compromisso")).to_be_visible()
        total = page.locator(".produto").count()
        self.assertGreaterEqual(total, 32)
        page.locator("#ver-catalogo").click()
        expect(page.locator(".produto:visible")).to_have_count(total)
        page.locator("#searchInput").fill("futebol de sabao")
        # O canhão de espuma também menciona futebol de sabão na descrição.
        expect(page.locator(".produto:visible")).to_have_count(3)
        self.assertEqual(page.locator("footer a[href^=mailto]").get_attribute("href"),
                         page.locator("#atendimento a[href^=mailto]").get_attribute("href"))
        for largura in [320, 390, 1280]:
            page.set_viewport_size({"width": largura, "height": 800})
            self.assertTrue(page.evaluate("document.documentElement.scrollWidth <= innerWidth"))
        self.assertTrue(all((SITE / src).is_file() for src in page.locator("img").evaluate_all(
            "(imagens) => imagens.map(i=>i.getAttribute('src'))")))

    def test_fliperamas_consultam_modelos_distintos(self):
        page = self.page
        page.route("**/.netlify/functions/pedidos", lambda rota: rota.fulfill(json=[
            {"id": "28", "nome": "Fliperama", "descricao": "Padrão"},
            {"id": "46", "nome": "Fliperama", "descricao": "32 polegadas"},
        ]))
        expect(page.get_by_role("heading", name="Fliperama grande de 32 polegadas")).to_be_visible()
        page.locator("#searchInput").fill("fliperama 32")
        expect(page.locator(".produto:visible")).to_have_count(1)
        foto = page.locator(".produto:visible img")
        foto.scroll_into_view_if_needed()
        foto.evaluate("img => img.decode()")
        page.get_by_role("link", name="Consultar datas de Fliperama grande de 32 polegadas").click()
        seletores = page.locator("#linhas-pedido select")
        expect(seletores.first).to_have_value("46")
        page.locator("#searchInput").fill("fliperama")
        page.get_by_role("link", name="Consultar datas de Fliperama", exact=True).click()
        expect(seletores.last).to_have_value("28")

    def test_fliperama_padrao_indisponivel_nao_seleciona_o_grande(self):
        page = self.page
        page.route("**/.netlify/functions/pedidos", lambda rota: rota.fulfill(json=[
            {"id": "46", "nome": "Fliperama", "descricao": "32 polegadas"},
        ]))
        page.locator("#searchInput").fill("fliperama")
        page.get_by_role("link", name="Consultar datas de Fliperama", exact=True).click()
        expect(page.locator("#estado-catalogo")).to_contain_text("fora da seleção")
        expect(page.locator("#linhas-pedido select")).to_have_value("")

    def test_cep_indisponivel_e_endereco_editavel(self):
        self.page.route("https://viacep.com.br/**", lambda r: r.abort())
        self.campo("cep").fill("99999999")
        expect(self.page.locator("#estado-cep")).to_contain_text("preencher")
        self.campo("logradouro").fill("Estrada do evento")
        expect(self.campo("logradouro")).to_have_value("Estrada do evento")

    def test_seletor_nativo_bloqueia_horas_anteriores_ou_iguais(self):
        self.page.add_init_script("HTMLDialogElement.prototype.showModal = undefined")
        self.page.reload()
        self.campo("dia").fill("2090-12-21")
        self.page.locator("#linhas-pedido select").select_option("3")
        self.campo("inicio").fill("22:00")
        expect(self.campo("fim")).to_have_attribute("min", "22:01")
        for invalido in ["01:00", "22:00"]:
            self.campo("fim").fill(invalido)
            self.assertFalse(self.campo("fim").evaluate("el => el.checkValidity()"))
            expect(self.page.locator("#enviar-pedido")).to_be_disabled()
        self.campo("fim").fill("23:59")
        expect(self.page.locator("#enviar-pedido")).to_be_enabled()

    def preparar_envio(self):
        self.conversas = []

        def interceptar(rota):
            self.conversas.append(rota.request.url)
            rota.fulfill(status=204)

        self.page.route("https://wa.me/**", interceptar)
        for campo, valor in {"dia": "2090-12-21", "cliente_nome": "Teste QA", "cliente_telefone": "11900000000",
                             "logradouro": "Rua Teste", "numero": "1", "localidade": "São Paulo", "uf": "SP"}.items():
            self.campo(campo).fill(valor)
        self.page.locator("#linhas-pedido select").select_option("4")
        botao = self.page.locator("#enviar-pedido")
        expect(botao).to_be_enabled()
        return botao

    def test_nao_abre_whatsapp_sem_protocolo_valido(self):
        self.respostas = ["sem-protocolo", "outro-pedido"]
        self.preparar_envio().click()
        expect(self.page.locator("#estado-pedido")).to_contain_text("Não conseguimos confirmar")
        expect(self.campo("cliente_nome")).to_have_value("Teste QA")
        expect(self.page.locator("#mensagem-pedido")).to_be_hidden()
        self.assertEqual(self.pedidos[0], self.pedidos[1])
        self.assertEqual(self.conversas, [])

    def test_perda_de_resposta_repete_uma_vez_com_a_mesma_chave(self):
        self.respostas = ["perdeu-resposta", 202]
        botao = self.preparar_envio()
        with self.page.expect_request("https://wa.me/**"):
            botao.click()
        self.assertEqual(self.pedidos[0], self.pedidos[1])
        protocolo = "LY-" + self.pedidos[0]["chave_criacao"].replace("-", "")[:12].upper()
        expect(self.page.locator("#estado-pedido")).to_contain_text(protocolo)
        self.assertEqual(len(self.conversas), 1)
        self.assertIn(protocolo, parse_qs(urlparse(self.conversas[0]).query)["text"][0])

    def test_preenchimento_oculto_nao_simula_sucesso_e_permite_recuperar(self):
        self.respostas = [422, 202]
        botao = self.preparar_envio()
        self.campo("website").evaluate("el => el.value = 'autofill'")
        botao.click()
        expect(self.page.locator("#estado-pedido")).to_contain_text("Pedido não registrado")
        expect(self.campo("cliente_nome")).to_have_value("Teste QA")
        expect(self.campo("website")).to_have_value("")
        self.assertEqual(self.conversas, [])
        with self.page.expect_request("https://wa.me/**"):
            botao.click()
        self.assertEqual(self.pedidos[1]["website"], "")
        expect(self.page.locator("#estado-pedido")).to_contain_text("Protocolo LY-")

    def test_pedido_com_rolinho_no_mesmo_dia_e_reenvio(self):
        page = self.page
        self.respostas = [400, 202]
        conversas = []

        def abrir_conversa(rota):
            conversas.append(rota.request.url)
            # Simula o celular permanecendo no site na primeira vez. A reabertura navega de fato.
            if len(conversas) == 1:
                return rota.fulfill(status=204)
            rota.fulfill(content_type="text/html", body="<title>Conversa de teste</title>")

        page.route("https://wa.me/**", abrir_conversa)
        page.route("https://viacep.com.br/**", lambda r: r.fulfill(json={
            "logradouro": "Praça da Sé", "bairro": "Sé", "localidade": "São Paulo", "uf": "SP"
        }))
        self.campo("dia").fill("2090-12-21")
        page.get_by_role("button", name="Início, 10:00").click()
        hora = page.get_by_role("spinbutton", name="Hora", exact=True)
        minuto = page.get_by_role("spinbutton", name="Minuto")
        hora.press("End")
        minuto.press("ArrowDown")
        page.get_by_role("button", name="Usar horário").click()
        expect(self.campo("inicio")).to_have_value("23:01")
        expect(page.locator('#pedido-festa input[type="date"]')).to_have_count(1)
        expect(self.campo("fim")).to_have_value("")
        page.get_by_role("button", name="Término, Escolher horário").click()
        hora.press("Home")
        page.get_by_role("button", name="Cancelar").click()
        expect(self.campo("fim")).to_have_value("")
        page.get_by_role("button", name="Término, Escolher horário").click()
        hora.press("Home")
        minuto.press("Home")
        expect(hora).to_have_attribute("aria-valuenow", "23")
        expect(minuto).to_have_attribute("aria-valuenow", "2")
        minuto.press("End")
        page.get_by_role("button", name="Usar horário").click()
        expect(self.campo("fim")).to_have_value("23:59")
        expect(self.campo("dia")).to_have_value("2090-12-21")
        self.campo("cep").fill("01001000")
        expect(self.campo("logradouro")).to_have_value("Praça da Sé")
        self.campo("numero").fill("12")
        self.campo("cliente_nome").fill("Lívia & João")
        self.campo("cliente_telefone").fill("11900000000")
        linhas = page.locator(".pedido-linha")
        primeira = linhas.first
        expect(primeira.get_by_label("Quantidade")).to_be_hidden()
        primeira.locator("select").select_option("3")
        primeira.get_by_label("Quantidade").fill("2")
        primeira.locator("select").select_option("4")
        expect(primeira.get_by_label("Quantidade")).to_be_hidden()
        expect(primeira.locator("input")).to_have_value("1")
        primeira.locator("select").select_option("3")
        primeira.get_by_label("Quantidade").fill("2")
        page.locator("#mais-item").click()
        linhas.last.locator("select").select_option("4")
        expect(linhas.last.get_by_label("Quantidade")).to_be_hidden()
        expect(primeira.get_by_label("Quantidade")).to_have_value("2")
        page.locator("#enviar-pedido").click()
        expect(page.locator("#estado-pedido")).to_contain_text("Tente de novo")
        expect(page.locator("#mensagem-pedido")).to_be_hidden()
        self.assertEqual(conversas, [])
        with page.expect_request("https://wa.me/**"):
            page.locator("#enviar-pedido").click()
        expect(page.locator("#estado-pedido")).to_contain_text("Pedido recebido")
        expect(page.locator("#enviar-pedido")).to_have_text("Pedir orçamento sem compromisso")
        self.assertEqual(self.pedidos[0], self.pedidos[1])
        self.assertEqual(self.pedidos[0]["itens"], [
            {"variacao_id": "3", "quantidade": 2}, {"variacao_id": "4", "quantidade": 1},
        ])
        self.assertEqual(self.pedidos[0]["inicio"], "2090-12-21T23:01:00-03:00")
        self.assertEqual(self.pedidos[0]["fim"], "2090-12-21T23:59:00-03:00")
        self.assertIn("Praça da Sé, 12, Sé, São Paulo, SP", self.pedidos[0]["endereco"])
        expect(self.campo("cep")).to_have_value("")
        expect(page.get_by_role("button", name="Início, 10:00")).to_be_visible()
        reabrir = page.get_by_role("link", name="Abrir mensagem no WhatsApp")
        expect(reabrir).to_be_visible()
        self.assertEqual(conversas, [reabrir.get_attribute("href")])
        url = urlparse(conversas[0])
        self.assertEqual((url.hostname, url.path), ("wa.me", "/5511988681520"))
        mensagem = parse_qs(url.query)["text"][0]
        self.assertIn("Oi! Sou Lívia & João e gostaria de um orçamento sem compromisso.", mensagem)
        self.assertIn("21/12/2090, das 23:01 às 23:59", mensagem)
        self.assertIn("2 × Futebol de sabão · 8 × 4 m\n1 × Castelinho · Padrão", mensagem)
        self.assertIn("Local da festa: " + self.pedidos[0]["endereco"], mensagem)
        reabrir.click()
        expect(page).to_have_title("Conversa de teste")
        self.assertEqual(conversas, [conversas[0]] * 2)
        self.assertEqual(len(self.pedidos), 2, "Reabrir a conversa não envia outro POST.")


if __name__ == "__main__":
    unittest.main()
