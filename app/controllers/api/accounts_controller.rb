module Api
  class AccountsController < BaseController
    before_action :manager!

    def index
      render json: User.includes(:supplier).order(:email).map { |u|
        { id: u.id.to_s, email: u.email, name: u.display_name, manager: u.manager?,
          supplier_id: u.supplier&.public_id, blocked: !u.enabled?, own: u == current_user,
          version: u.lock_version }
      }
    end

    def save
      body = json_body
      User.transaction do
        current_user.lock!
        manager!
        user = body.key?("id") ? User.lock.find(body.fetch("id")) : User.new
        if user.persisted?
          Portal::Error.conflict! unless body["version"] == user.lock_version
        end
        if body["action_type"] == "password"
          raise Portal::Error if user.new_record?
          change_password(user, body)
        else
          Portal::Error.forbidden! if user == current_user
          profile = body.fetch("profile", "")
          raise Portal::Error unless %w[manager team supplier].include?(profile)
          raise Portal::Error unless %w[on off].include?(body["status"])
          supplier = Supplier.find_by!(public_id: body.fetch("company", "")) if profile == "supplier"
          user.assign_attributes(email: body["email"].to_s.strip.downcase, display_name: body["person"].to_s.strip,
            admin: supplier.nil?, supplier: supplier, manager: profile == "manager", enabled: body["status"] == "on")
          change_password(user, body) if user.new_record?
        end
        user.save!
      end
      bypass_sign_in current_user.reload if current_user.id.to_s == body["id"].to_s
      render json: { ok: true }
    rescue ActiveRecord::StaleObjectError
      Portal::Error.conflict!
    end

    private

    def manager!
      Portal::Error.forbidden! unless current_user.manages_accounts?
    end

    def change_password(user, body)
      value = body["password"]
      raise Portal::Error unless value.is_a?(String) && value.length >= 12 && value.bytesize <= 72 && value.present?
      user.password = value
    end
  end
end
