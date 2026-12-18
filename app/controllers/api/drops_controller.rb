module Api
  class DropsController < BaseController
    before_action :admin!, only: :create

    def index
      rows = current_user.visible_drops.order(:position, :id)
      rows = rows.includes(:suppliers) if current_user.admin?
      Portal::Error.forbidden! if !current_user.admin? && rows.empty?
      render json: rows.map { |row| serialize(row) }
    end

    def create
      data = Portal::Launch.drop(json_body["data"])
      id = json_body.fetch("id", "")
      raise Portal::Error unless id.is_a?(String)

      drop = Drop.transaction do
        row = if id.empty?
          Drop.create!(payload: data)
        else
          existing = Drop.lock.find_by!(public_id: id)
          Portal::Error.conflict! unless json_body["version"] == existing.version
          existing.update!(payload: data, version: existing.version + 1)
          existing
        end
        row.suppliers = readers(json_body["readers"]) if json_body.key?("readers")
        row
      end
      render json: { id: drop.public_id, version: drop.version }, status: id.empty? ? 201 : 200
    end

    private

    def serialize(row)
      item = row.payload.merge(id: row.public_id, version: row.version, position: row.position)
      item[:readers] = row.suppliers.map(&:public_id) if current_user.admin?
      item
    end

    def readers(ids)
      raise Portal::Error unless ids.is_a?(Array) && ids.all?(String)
      suppliers = Supplier.where(public_id: ids).to_a
      raise Portal::Error unless suppliers.size == ids.uniq.size
      suppliers
    end
  end
end
