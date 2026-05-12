require('dotenv').config()
const bcrypt = require('bcrypt')
const fs = require("fs");
const path = require("path");
const express = require("express");
const helmet = require('helmet')
const rateLimit = require('express-rate-limit')
const bodyParser = require("body-parser");
const multer = require("multer");
const session = require("express-session");
const QRCode = require("qrcode");

const app = express();

app.use(helmet())

const limiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 100
})

app.use(limiter)

const port = 3000;

const caminhoVisitantes = path.join(__dirname, "visitantes.json");
const caminhoMembros = path.join(__dirname, "membros.json");

if (!fs.existsSync(caminhoVisitantes)) {
    fs.writeFileSync(caminhoVisitantes, "[]");
}

if (!fs.existsSync(caminhoMembros)) {
    fs.writeFileSync(caminhoMembros, "[]");
}

let visitantes = JSON.parse(fs.readFileSync(caminhoVisitantes, "utf8"));
let membros = JSON.parse(fs.readFileSync(caminhoMembros, "utf8"));

function criarBackup(nome = "geral") {
    const pastaBackup = path.join(__dirname, "backup");

    if (!fs.existsSync(pastaBackup)) {
        fs.mkdirSync(pastaBackup, { recursive: true });
    }

    const origem = path.join(__dirname, "membros.json");

    if (!fs.existsSync(origem)) {
        fs.writeFileSync(origem, "[]");
    }

    const data = new Date();
    const nomeLimpo = String(nome).replace(/\s+/g, "_");

    const nomeArquivo =
        "backup-" + nomeLimpo + "-" +
        data.getFullYear() + "-" +
        String(data.getMonth() + 1).padStart(2, "0") + "-" +
        String(data.getDate()).padStart(2, "0") + "_" +
        String(data.getHours()).padStart(2, "0") + "-" +
        String(data.getMinutes()).padStart(2, "0") + "-" +
        String(data.getSeconds()).padStart(2, "0") +
        ".json";

    const destino = path.join(pastaBackup, nomeArquivo);

    fs.copyFileSync(origem, destino);
}
// CONFIGURAR MULTER (UPLOAD DE FOTO)
const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        const caminho = path.join(__dirname, "public", "uploads");
        cb(null, caminho);
    },
    filename: function (req, file, cb) {
        cb(null, Date.now() + "-" + file.originalname);
    }
});

const upload = multer({ storage: storage });

// CONFIGURAÇÕES
app.use(bodyParser.urlencoded({ extended: false }));
app.use(express.static("public"));

app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));

app.use(session({
  secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: true
}));

// ROTA PRINCIPAL
app.get("/", (req, res) => {
    const totalMembros = membros.length;

    const hoje = new Date();
    const mesAtual = hoje.getMonth() + 1;

    const aniversariantes = membros.filter(function (m) {
        if (!m.nascimento) return false;

        const data = new Date(m.nascimento);
        const mes = data.getMonth() + 1;

        return mes === mesAtual;
    });

    const totalAniversariantes = aniversariantes.length;

    const congregacoes = {};

    membros.forEach(function (m) {
        if (!congregacoes[m.congregacao]) {
            congregacoes[m.congregacao] = 0;
        }

        congregacoes[m.congregacao]++;
    });

    res.render("index", {
        totalMembros,
        totalAniversariantes,
        congregacoes
    });
});

app.get("/qrcode", async (req, res) => {
    try {

        // 👇 COLOCA EXATAMENTE AQUI
        const linkFormulario = "https://subgranular-natashia-acclivous.ngrok-free.dev/pre-cadastro-publico";

        const qrCodeImagem = await QRCode.toDataURL(linkFormulario);

        res.render("qrcode", {
            linkFormulario,
            qrCodeImagem
        });

    } catch (erro) {
        console.error("Erro ao gerar QR Code:", erro);
        res.send("Erro ao gerar QR Code.");
    }
});

app.get("/cadastro", (req, res) => {
    if (!req.session.logado) {
        return res.redirect("/login");
    }

    res.render("cadastro");
});

// PRÉ-CADASTRO PÚBLICO
app.get("/pre-cadastro-publico", (req, res) => {
    res.render("pre-cadastro-publico");
});
app.get("/pre-cadastro-sucesso", (req, res) => {
    res.render("pre-cadastro-sucesso");
});
// SALVAR MEMBRO
app.post("/salvar", upload.single("foto"), (req, res) => {
    const nome = req.body.nome.toUpperCase();
    const telefone = req.body.telefone.replace(/\D/g, "");
    const endereco = req.body.endereco.toUpperCase();
    const nascimento = req.body.nascimento;
    const cpf = req.body.cpf.replace(/\D/g, "");
    const rg = req.body.rg.replace(/\D/g, "");
    const estadoCivil = req.body.estadoCivil.toUpperCase();
    const congregacao = req.body.congregacao.toUpperCase();
    const ministerio = req.body.ministerio;
    const batismo = req.body.batismo;
    const foto = req.file ? req.file.filename : "sem-foto.png";

    membros.push({
        nome,
        telefone,
        endereco,
        nascimento,
        cpf,
        rg,
        estadoCivil,
        congregacao,
        ministerio,
        batismo,
        foto
    });

    criarBackup(nome);
    fs.writeFileSync("membros.json", JSON.stringify(membros, null, 2));
    res.redirect("/membros");
});

function mascararCPF(cpf) {
    if (!cpf) return "";

    cpf = String(cpf).replace(/\D/g, "");

    if (cpf.length !== 11) return cpf;

    return cpf.replace(/(\d{3})\d{6}(\d{2})/, "$1*****$2");
}

// PRÉ-CADASTRO PÚBLICO
app.get("/pre-cadastro-publico", (req, res) => {
    res.render("pre-cadastro-publico");
});

app.post("/pre-cadastro-publico", upload.single("foto"), (req, res) => {
    const nome = req.body.nome ? req.body.nome.toUpperCase() : "";
    const telefone = req.body.telefone ? req.body.telefone.replace(/\D/g, "") : "";
    const endereco = req.body.endereco ? req.body.endereco.toUpperCase() : "";
    const nascimento = req.body.nascimento || "";
    const cpf = req.body.cpf ? req.body.cpf.replace(/\D/g, "") : "";
    const rg = req.body.rg ? req.body.rg.replace(/\D/g, "") : "";
    const estadoCivil = req.body.estadoCivil ? req.body.estadoCivil.toUpperCase() : "";
    const congregacao = req.body.congregacao ? req.body.congregacao.toUpperCase() : "";
    const ministerio = req.body.ministerio ? req.body.ministerio.toUpperCase() : "";
    const batismo = req.body.batismo ? req.body.batismo.toUpperCase() : "";
    const foto = req.file ? req.file.filename : "sem-foto.png";

    visitantes.push({
        nome,
        telefone,
        endereco,
        nascimento,
        cpf,
        rg,
        estadoCivil,
        congregacao,
        ministerio,
        batismo,
        foto,
        dataVisita: new Date().toISOString().split("T")[0],
        membro: "NÃO"
    });

    fs.writeFileSync("visitantes.json", JSON.stringify(visitantes, null, 2));

    res.redirect("/pre-cadastro-sucesso");
});

app.post("/pre-cadastro", upload.single("foto"), (req, res) => {
    const nome = req.body.nome ? req.body.nome.toUpperCase() : "";
    const telefone = req.body.telefone ? req.body.telefone.replace(/\D/g, "") : "";
    const endereco = req.body.endereco ? req.body.endereco.toUpperCase() : "";
    const nascimento = req.body.nascimento || "";
    const estadoCivil = req.body.estadoCivil ? req.body.estadoCivil.toUpperCase() : "";
    const congregacao = req.body.congregacao ? req.body.congregacao.toUpperCase() : "";
    const ministerio = req.body.ministerio ? req.body.ministerio.toUpperCase() : "";
    const batismo = req.body.batismo ? req.body.batismo.toUpperCase() : "";
    const foto = req.file ? req.file.filename : "sem-foto.png";
    const observacao = req.body.observacao ? req.body.observacao.toUpperCase() : "";

    visitantes.push({
        nome,
        telefone,
        endereco,
        nascimento,
        estadoCivil,
        congregacao,
        ministerio,
        batismo,
        foto,
        observacao
    });

    fs.writeFileSync("visitantes.json", JSON.stringify(visitantes, null, 2));
    res.redirect("/visitantes");
});

app.get("/visitantes", (req, res) => {
    if (!req.session.logado) {
        return res.redirect("/login");
    }

    res.render("visitantes", { visitantes, mascararCPF });
});

// PÁGINA DE MEMBROS
app.get("/membros", (req, res) => {
    if (!req.session.logado) {
        return res.redirect("/login");
    }

    const busca = req.query.busca || "";
    const congregacao = req.query.congregacao || "";
    const msg = req.query.msg || "";

    let membrosFiltrados = membros;

    if (busca) {
        membrosFiltrados = membrosFiltrados.filter(function (m) {
            return m.nome.toLowerCase().includes(busca.toLowerCase());
        });
    }

    if (congregacao) {
        membrosFiltrados = membrosFiltrados.filter(function (m) {
            return m.congregacao === congregacao;
        });
    }

    res.render("membros", {
        membros: membrosFiltrados,
        busca: busca,
        congregacaoSelecionada: congregacao,
        msg: msg,
        mascararCPF
    });
});


// EXCLUIR MEMBRO
app.get("/excluir/:id", (req, res) => {
    if (!req.session.logado) {
        return res.redirect("/login");
    }

    const id = req.params.id;
    const membro = membros[id];

    if (!membro) {
        return res.redirect("/membros");
    }

    criarBackup(membro.nome);

    membros.splice(id, 1);

    fs.writeFileSync("membros.json", JSON.stringify(membros, null, 2));

    res.redirect("/membros?msg=excluido");
});

// LOGIN
app.get("/login", (req, res) => {
    res.render("login", { erro: null });
});

app.post("/login", async (req, res) => {
    const usuario = req.body.usuario;
    const senha = req.body.senha;

    const usuarioCorreto = "ADPI_Itatiba";

    const senhaHash = "$2b$10$JKYhvJ1ppL4aXMl64Sx.muyK9bPI8H0o0hitGqQggEzElJ3EdSC5e";

    const senhaCorreta = await bcrypt.compare(senha, senhaHash);

    if (usuario === usuarioCorreto && senhaCorreta) {
        req.session.logado = true;
        res.redirect("/");
    } else {
        res.render("login", { erro: "Usuário ou senha inválidos" });
    }
});

app.get("/logout", (req, res) => {
    req.session.destroy();
    res.redirect("/login");
});

// VER FICHA DO MEMBRO
app.get("/membro/:id", (req, res) => {
    const id = req.params.id;
    const membro = membros[id];

    res.render("membro", { membro });
});

app.get("/editar/:id", (req, res) => {
    const id = req.params.id;
    const membro = membros[id];

    res.render("editar", { membro, id });
});

app.post("/atualizar/:id", (req, res) => {
    const id = req.params.id;

    membros[id].nome = req.body.nome.toUpperCase();
    membros[id].telefone = req.body.telefone.replace(/\D/g, "");
    membros[id].endereco = req.body.endereco.toUpperCase();
    membros[id].nascimento = req.body.nascimento;
    membros[id].cpf = req.body.cpf.replace(/\D/g, "");
    membros[id].rg = req.body.rg.replace(/\D/g, "");
    membros[id].estadoCivil = req.body.estadoCivil.toUpperCase();
    membros[id].congregacao = req.body.congregacao.toUpperCase();
    membros[id].ministerio = req.body.ministerio ? req.body.ministerio.toUpperCase() : "";
    membros[id].batismo = req.body.batismo ? req.body.batismo.toUpperCase() : "";

    fs.writeFileSync("membros.json", JSON.stringify(membros, null, 2));

    res.redirect("/membros");
});

app.get("/aniversariantes", (req, res) => {
    const hoje = new Date();
    const mesAtual = hoje.getMonth() + 1;

    const aniversariantes = membros.filter(function (m) {
        if (!m.nascimento) return false;

        const data = new Date(m.nascimento);
        const mes = data.getMonth() + 1;

        return mes === mesAtual;
    });

    res.render("aniversariantes", { aniversariantes });
});

app.get("/carteirinha/:id", (req, res) => {
    const id = req.params.id;
    const membro = membros[id];

    res.render("carteirinha", { membro });
});

app.get("/backups", (req, res) => {
    if (!req.session.logado) {
        return res.redirect("/login");
    }

    const pastaBackup = path.join(__dirname, "backup");
    let arquivos = [];

    if (fs.existsSync(pastaBackup)) {
        arquivos = fs.readdirSync(pastaBackup);
    }

    res.render("backups", { arquivos });
});

app.get("/restaurar/:nomeArquivo", (req, res) => {
    if (!req.session.logado) {
        return res.redirect("/login");
    }

    const nomeArquivo = req.params.nomeArquivo;
    const caminhoBackup = path.join(__dirname, "backup", nomeArquivo);
    const caminhoMembros = path.join(__dirname, "membros.json");

    if (fs.existsSync(caminhoBackup)) {
        fs.copyFileSync(caminhoBackup, caminhoMembros);

        const dados = fs.readFileSync(caminhoMembros, "utf8");
        membros = JSON.parse(dados);
    }

    res.redirect("/membros?msg=restaurado");
});

app.get("/visitante/:id", (req, res) => {
    if (!req.session.logado) {
        return res.redirect("/login");
    }

    const id = req.params.id;
    const visitante = visitantes[id];

    if (!visitante) {
        return res.redirect("/visitantes");
    }

    res.render("visitante", { visitante });
});

app.get("/tornar-membro/:id", (req, res) => {
    if (!req.session.logado) {
        return res.redirect("/login");
    }

    const id = req.params.id;
    const visitante = visitantes[id];

    if (!visitante) {
        return res.redirect("/visitantes");
    }

    criarBackup(visitante.nome);

    membros.push({
        nome: visitante.nome,
        telefone: visitante.telefone,
        endereco: visitante.endereco,
        nascimento: visitante.nascimento,
        cpf: "",
        rg: "",
        estadoCivil: visitante.estadoCivil,
        congregacao: visitante.congregacao,
        ministerio: visitante.ministerio,
        batismo: visitante.batismo,
        foto: visitante.foto
    });

    visitantes.splice(id, 1);

    fs.writeFileSync("membros.json", JSON.stringify(membros, null, 2));
    fs.writeFileSync("visitantes.json", JSON.stringify(visitantes, null, 2));

    res.redirect("/membros?msg=convertido");
});

// INICIAR SERVIDOR
app.listen(port, "0.0.0.0", () => {
    console.log(`Servidor rodando na porta ${port}`);
});