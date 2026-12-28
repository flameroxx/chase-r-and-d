require "test_helper"

class PortalTest < ActionDispatch::IntegrationTest
  test "somente gerenciadores alteram contas e vinculam contatos" do
    [@member, @admin].each do |user|
      sign_in user
      get "/api/accounts", as: :json
      assert_response :forbidden
      post "/api/accounts", params: { profile: "manager" }, as: :json
      assert_response :forbidden
      post "/api/suppliers", params: { name: "Teste" }, as: :json
      assert_response :forbidden
      sign_out user
    end
  end

  test "gestão de equipe, redefinição, bloqueio e proteção da própria conta" do
    @admin.update!(manager: true)
    sign_in @admin
    attrs = { email: "staff@example.invalid", profile: "team", status: "on", password: SecureRandom.hex(16) }
    post "/api/accounts", params: attrs, as: :json
    assert_response :success
    staff = User.find_by!(email: attrs[:email])
    assert staff.admin?
    assert_not staff.manager?
    get "/api/accounts", as: :json
    assert_response :success
    assert_not_includes response.body, staff.encrypted_password
    password = SecureRandom.hex(16)
    post "/api/accounts", params: { id: staff.id, version: staff.lock_version, action_type: "password", password: password }, as: :json
    assert_response :success
    assert staff.reload.valid_password?(password)
    post "/api/accounts", params: attrs.merge(id: staff.id, version: staff.lock_version, status: "off"), as: :json
    assert_response :success
    assert_not staff.reload.active_for_authentication?
    post "/api/accounts", params: attrs.merge(id: @admin.id, version: @admin.lock_version), as: :json
    assert_response :forbidden
  end

  setup do
    @admin = new_user
    @a = Supplier.create!(name: "Fábrica A")
    @b = Supplier.create!(name: "Fábrica B")
    @member = new_user(supplier: @a)
  end

  test "cabeçalhos de identidade externos não abrem sessão" do
    get "/api/portal", headers: { "Oai-Authenticated-User-Email" => @admin.email, "Oai-Authenticated-User-Id" => "test" }, as: :json
    assert_response :unauthorized
    get "/"
    assert_redirected_to new_user_session_path
    get new_user_session_path
    assert_select "form input[type=password]"
    assert_equal "same-origin", response.headers["Referrer-Policy"]
  end

  test "autenticação individual e encerramento da sessão" do
    password = SecureRandom.hex(16)
    @member.update!(password: password)
    post user_session_path, params: { user: { email: @member.email, password: password } }
    assert_response :redirect
    get "/"
    assert_response :success
    assert_select "#identity"
    assert_select "script[type=module]"
    post destroy_user_session_path
    get "/api/portal", as: :json
    assert_response :unauthorized
  end

  test "vínculo de contato não concede administração nem revela senha" do
    @admin.update!(manager: true)
    sign_in @admin
    password = SecureRandom.hex(16)
    post "/api/suppliers", params: { name: @a.name, email: "teste@example.invalid",
      password: password, admin: true }, as: :json
    assert_response :created
    user = @a.users.find_by!(email: "teste@example.invalid")
    assert_not user.admin?
    assert user.valid_password?(password)
    get "/api/portal", as: :json
    assert_not_includes response.body, password
    assert_not_includes response.body, user.encrypted_password
  end

  test "escopo da ficha, campos comerciais e permissões de escrita" do
    sign_in @admin
    item = create_item(@a)
    foreign = create_item(@b)
    change_field(item, "factor", "4")
    assert_response :success
    sign_in @member
    get "/api/portal", as: :json
    assert_equal [item.public_id], response.parsed_body.fetch("products").pluck("id")
    get "/api/products/#{foreign.public_id}", as: :json
    assert_response :not_found
    change_field(foreign, "notes", "Teste")
    assert_response :not_found
    change_field(item, "name", "Indevido", version: 1)
    assert_response :forbidden
    change_field(item, "cost", "10.50")
    assert_response :success
    assert_equal "42.00", item.revisions.find_by!(field: "retailPrice").value
    get "/api/products/#{item.public_id}", as: :json
    fields = response.parsed_body.fetch("revisions").pluck("field")
    assert_empty fields & Portal::Fields::PRIVATE
    assert_not response.parsed_body.key?("sourceFields")
    get "/api/payments", as: :json
    assert_response :forbidden
  end

  test "escrita concorrente preserva o histórico" do
    sign_in @admin
    item = create_item(@a)
    change_field(item, "notes", "Primeira")
    assert_response :success
    change_field(item, "notes", "Conflito")
    assert_response :conflict
    change_field(item, "notes", "Segunda", version: 1)
    assert_response :success
    assert_equal ["Primeira", "Segunda"], item.revisions.where(field: "notes").order(:version).pluck(:value)
  end

  test "pedido compartilhado migra o rascunho e mantém o escopo do fornecedor" do
    sign_in @admin
    first = create_item(@a)
    other = create_item(@a)
    foreign = create_item(@b)
    change_field(first, "orderPayment", { total: "30", paid: "10" }.to_json)
    assert_response :success
    [first, other, foreign].each do |item|
      change_field(item, "orderNumber", "TESTE")
      assert_response :success
    end
    assert_equal first.reload.purchase_order_id, other.reload.purchase_order_id
    assert_not_equal first.purchase_order_id, foreign.reload.purchase_order_id
    change_field(other, "orderPayment", { total: "30", paid: "15" }.to_json, version: 1, order: "ANTIGO")
    assert_response :conflict
    get "/api/payments", as: :json
    assert_equal 1, response.parsed_body.size
    assert_equal "10.00", JSON.parse(response.parsed_body.first.fetch("value")).fetch("paid")
  end

  test "coleção exige concessão explícita e versão atual" do
    sign_in @admin
    data = { name: "Coleção fictícia", hex: "#334455", products: [] }
    post "/api/drops", params: { data: data, readers: [@a.public_id] }, as: :json
    assert_response :created
    id = response.parsed_body.fetch("id")
    post "/api/drops", params: { id: id, data: data, version: 0 }, as: :json
    assert_response :conflict
    sign_in @member
    get "/api/drops", as: :json
    assert_equal [id], response.parsed_body.pluck("id")
    assert_not response.parsed_body.first.key?("readers")
    post "/api/drops", params: { data: data }, as: :json
    assert_response :forbidden
    sign_in new_user(supplier: @b)
    get "/api/drops", as: :json
    assert_response :forbidden
  end

  test "contratos ficam privados e arquivos incompatíveis são rejeitados" do
    sign_in @admin
    item = create_item(@a)
    url = "/api/products/#{item.public_id}"
    headers = { "Content-Type" => "application/pdf", "X-Filename" => "teste.pdf", "X-Field-Version" => "0" }
    post "#{url}/fields/contractFile", params: "texto inválido", headers: headers
    assert_response :unprocessable_entity
    post "#{url}/fields/contractFile", params: "%PDF-1.4\n%%EOF\n", headers: headers
    assert_response :success
    get "#{url}/file/contractFile/1"
    assert_response :success
    assert_equal "application/pdf", response.media_type
    sign_in @member
    get "#{url}/file/contractFile/1"
    assert_response :forbidden
    sign_in new_user(supplier: @b)
    get "#{url}/file/contractFile/1"
    assert_response :not_found
  end

  test "a definição do nome registra a data uma vez e preserva a ficha original e o check" do
    sign_in @admin
    product = create_item(@a, name: "Referência inicial")
    drop = Drop.create!(payload: { "products" => [{ "name" => "Referência inicial", "selected" => true }] })
    change_field(product, "finalName", "Modelo aprovado")
    assert_response :success
    assert_equal Date.current.iso8601, product.revisions.find_by!(field: "namedOn").value
    assert_equal "Referência inicial", product.revisions.find_by!(field: "name").value
    assert_equal({ "name" => "Modelo aprovado", "selected" => true }, drop.reload.payload["products"].first)
    assert_equal 2, drop.version
    change_field(product, "finalName", "Modelo revisado", version: 1)
    assert_response :success
    assert_equal 1, product.revisions.where(field: "namedOn").count
    assert_equal "Modelo revisado", drop.reload.payload["products"].first["name"]
    row = Portal::Presenter.new(@admin).panel[:products].find { |p| p[:id] == product.public_id }
    refute_includes row[:pendingFields], "finalName"
  end

  test "não troca nomes ambíguos entre fornecedores nem substitui data manual" do
    sign_in @admin
    product = create_item(@a)
    create_item(@b)
    drop = Drop.create!(payload: { "products" => [{ "name" => "Modelo teste", "selected" => false }] })
    change_field(product, "namedOn", "2026-10-02")
    assert_response :success
    change_field(product, "finalName", "Peça revisada")
    assert_response :success
    assert_equal "2026-10-02", product.revisions.where(field: "namedOn").sole.value
    assert_equal "Modelo teste", drop.reload.payload["products"].first["name"]
  end

end
