module Api
  class ProductsController < BaseController
    before_action :admin!, only: :create
    before_action :load_product, except: :create

    def create
      raise Portal::Error unless json_body["supplier_id"].is_a?(String)
      supplier = Supplier.find_by!(public_id: json_body["supplier_id"])
      product = Product.transaction do
        order = supplier.purchase_orders.create!
        item = supplier.products.create!(creator: current_user.email, purchase_order: order)
        values = json_body.slice("name", "gender", "developmentYear", "collection", "launch")
        values["name"] ||= ""
        values["status"] = Portal::Fields::STAGES.first
        values.each do |field, raw|
          text = Portal::Fields.normalize(field, raw)
          item.revisions.create!(field: field, version: 1, value: text, author: current_user.email) if text.present?
        end
        item
      end
      render json: { id: product.public_id }, status: 201
    end

    def show
      render json: Portal::Presenter.new(current_user).detail(@product)
    end

    def update_field
      Portal::UpdateField.new(@product, current_user, params[:field], request).call
      render json: { ok: true }
    end

    def file
      field = params[:field]
      raise ActiveRecord::RecordNotFound unless Portal::Upload::TYPES.key?(field)
      shared = Portal::Fields::ORDER_FILES.include?(field)
      admin! if shared
      owner = shared ? @product.purchase_order : @product
      revision = owner.revisions.find_by!(field: field, version: params[:version].to_i)
      index = field == "fitting" ? params[:photo].to_s : "0"
      raise ActiveRecord::RecordNotFound unless /\A\d{1,6}\z/.match?(index)
      attachment = revision.files_attachments.order(:id).offset(index.to_i).first!
      inline = field == "fitting" || (field == "sketch" && params.key?(:preview))
      send_data attachment.download, filename: attachment.filename.to_s, type: attachment.content_type,
        disposition: inline ? "inline" : "attachment"
    end

    private

    def load_product
      @product = current_user.visible_products.find_by!(public_id: params[:id])
    end
  end
end
