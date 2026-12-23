module Api
  class SuppliersController < BaseController
    before_action :admin!

    def rules
      supplier = Supplier.find_by!(public_id: params[:id])
      unless [true, false].include?(json_body["contract_workflow"]) && json_body["pilot_days"].is_a?(Integer)
        raise Portal::Error
      end
      supplier.with_lock do
        Portal::Error.conflict! unless supplier.lock_version == json_body["version"]
        supplier.update!(contract_workflow: json_body["contract_workflow"], pilot_days: json_body["pilot_days"])
      end
      render json: { ok: true }
    end

    def create
      Portal::Error.forbidden! unless current_user.manages_accounts?
      name = Portal::Launch.text(json_body, "name", 120)
      email = Portal::Launch.text(json_body, "email", 254).downcase
      password = json_body["password"]
      raise Portal::Error if name.blank? || !password.is_a?(String)
      Supplier.transaction do
        supplier = Supplier.find_or_create_by!(name: name)
        supplier.users.create!(email: email, password: password, admin: false)
      end
      render json: { ok: true }, status: 201
    end
  end
end
