import os
from flask import Flask, render_template, send_from_directory, jsonify, request

# Inicialização do App Flask
# Nome 'app' é obrigatório para o Vercel detectar a função
app = Flask(__name__, 
            template_folder='templates', 
            static_folder='static',
            static_url_path='/static')

# 1. Rota Principal - Serve o Frontend React (index.html pré-buildado)
@app.route('/')
def index():
    # Isso procura o arquivo index.html dentro da pasta /templates
    return render_template('index.html')

# 2. APIs do Sistema PIPA
@app.route('/api/auth/google-url')
def get_google_url():
    # Placeholder para a URL de autenticação Google OAuth
    return jsonify({"url": "/auth/callback?code=dummy_code"})

@app.route('/auth/callback')
def auth_callback():
    # Simulação de callback de autenticação para o frontend React
    return """
    <html>
        <body>
            <script>
                if (window.opener) {
                    window.opener.postMessage({ 
                        type: 'OAUTH_AUTH_SUCCESS', 
                        user: { 
                            name: 'Henrique Morais', 
                            email: 'dados.educacionais@pindamonhangaba.sp.gov.br',
                            picture: 'https://placehold.co/100'
                        } 
                    }, '*');
                    window.close();
                } else {
                    window.location.href = '/';
                }
            </script>
        </body>
    </html>
    """

# Mock Data para o Dashboard (Migrado do Streamlit para API)
@app.route('/api/dashboard/data')
def get_dashboard_data():
    data = [
        {'Escola': 'EM André Franco Montoro', 'N1': 10, 'N2': 15, 'Proficiencia': 250},
        {'Escola': 'EM Arantes Vasques', 'N1': 5, 'N2': 8, 'Proficiencia': 280},
        {'Escola': 'EM Dulce Pedrosa', 'N1': 20, 'N2': 25, 'Proficiencia': 210},
    ]
    return jsonify(data)

# 3. Rota de Fallback para Arquivos Estáticos na Raiz (como imagens e manifestos)
@app.route('/<path:filename>')
def serve_root_static(filename):
    # 1. Tenta servir da pasta public (onde o usuário colocou os ativos)
    public_path = os.path.join('public', filename)
    if os.path.exists(public_path):
        return send_from_directory('public', filename)
    
    # 2. Tenta servir da pasta static se o arquivo existir lá
    if os.path.exists(os.path.join(app.static_folder, filename)):
        return send_from_directory(app.static_folder, filename)
    
    # Fallback para o index.html (suporte a roteamento SPA se necessário)
    return render_template('index.html')

# No final do arquivo, o Vercel não precisa do app.run()
if __name__ == "__main__":
    # app.run(host='0.0.0.0', port=3000)
    pass
