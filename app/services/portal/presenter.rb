module Portal
  class Presenter
    def initialize(user)
      @user = user
    end

    def panel
      suppliers = @user.admin? ? Supplier.order(:name) : [@user.supplier]
      contacts = @user.manages_accounts? ? User.where(admin: false).includes(:supplier).order(:email) : []
      products = @user.visible_products.includes(:supplier, :purchase_order).order(created_at: :desc)
      current = latest_by_owner(Product, products.map(&:id), Fields::SUMMARY)
      shared = latest_by_owner(PurchaseOrder, products.map(&:purchase_order_id), Fields::ORDER_DATES)
      {
        manager: @user.manages_accounts?, admin: @user.admin?, email: @user.email,
        suppliers: suppliers.map do |supplier|
          { id: supplier.public_id, name: supplier.name, version: supplier.lock_version, pilot_days: supplier.pilot_days,
            contract_workflow: supplier.contract_workflow, can_read_drops: @user.admin? || supplier.drops.exists? }
        end,
        contacts: contacts.map { |u| { email: u.email, supplier_id: u.supplier.public_id } },
        products: products.map { |p| summary(p, current[p.id].to_a + shared[p.purchase_order_id].to_a) },
        catalog: @user.admin? ? CatalogEntry.order(:name).pluck(:name) : []
      }
    end

    def detail(product)
      order = product.purchase_order
      rows = product.revisions.to_a + order.revisions.to_a
      values = rows.sort_by(&:version).to_h { |r| [r.field, r.value] }
      pending = Fields.pending(values, product.source_fields)
      rows.reject! { |r| Fields::PRIVATE.include?(r.field) } unless @user.admin?
      result = {
        id: product.public_id, supplier_id: product.supplier.public_id,
        created: product.created_at.iso8601, pendingFields: pending,
        revisions: rows.sort_by { |r| [r.created_at, r.version] }.reverse.map(&:for_portal)
      }
      if @user.admin?
        result[:sourceFields] = product.source_fields || []
        result[:orderComparison] = order.comparison
      end
      result
    end

    def payments
      Error.forbidden! unless @user.admin?
      orders = PurchaseOrder.where.not(number: nil).includes(:supplier)
      current = latest_by_owner(PurchaseOrder, orders.map(&:id), %w[orderPayment revisedDelivery])
      orders.filter_map do |order|
        fields = current[order.id].to_a.index_by(&:field)
        payment = fields["orderPayment"]
        next unless payment
        { supplier_id: order.supplier.public_id, number: order.number, value: payment.value,
          revisedDelivery: fields["revisedDelivery"]&.value, contractTotal: order.comparison&.dig("total"),
          description: order.description }
      end
    end

    private

    def latest_by_owner(type, ids, fields)
      scope = Revision.where(owner_type: type.name, owner_id: ids, field: fields)
      # Versions, not timestamps or import sequence, determine the current field.
      newest = scope.select("owner_id, field, MAX(version) AS last_version").group(:owner_id, :field)
      scope.joins("INNER JOIN (#{newest.to_sql}) last_rows ON last_rows.owner_id = revisions.owner_id " \
                  "AND last_rows.field = revisions.field AND last_rows.last_version = revisions.version")
        .group_by(&:owner_id)
    end

    def summary(product, rows)
      values = rows.to_h { |r| [r.field, r.value] }
      pending = Fields.pending(values, product.source_fields)
      values.except!(*Fields::PRIVATE) unless @user.admin?
      values.merge(id: product.public_id, supplier_id: product.supplier.public_id,
        pendingFields: pending, sketchVersion: rows.find { |r| r.field == "sketch" }&.version)
    end
  end
end
