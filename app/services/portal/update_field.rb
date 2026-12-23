require "uri"

module Portal
  class UpdateField
    def initialize(product, user, field, request)
      @product = product
      @user = user
      @field = field
      @request = request
    end

    def call
      raise ActiveRecord::RecordNotFound unless Fields::ALL.include?(@field)
      Error.forbidden! if !@user.admin? && (@product.supplier_id != @user.supplier_id || Fields::LOCKED.include?(@field))
      raise Error, "O PV é calculado pelo custo e pelo fator." if @field == "retailPrice"
      base = @request.headers["X-Field-Version"].to_s
      raise Error unless /\A\d{1,10}\z/.match?(base)
      value = read_value
      @product.with_lock do
        @order = @product.purchase_order
        @order.lock!
        ensure_current_order(value)
        owner = Fields::SHARED.include?(@field) ? @order : @product
        previous = latest(owner, @field)
        Error.conflict! unless base.to_i == (previous&.version || 0)
        next if !@upload && value == (previous&.value || "")

        switch_order(value.presence) if @field == "orderNumber"
        record = owner.revisions.build(field: @field, value: value, version: base.to_i + 1, author: @user.email)
        record.files.attach(@upload.files) if @upload&.files&.any?
        record.save!
        apply_final_name(value, previous) if @field == "finalName"
        recalculate if %w[cost factor].include?(@field)
      end
    end

    private

    def latest(owner, field)
      owner.revisions.where(field: field).order(version: :desc).first
    end

    def read_value
      if Upload::TYPES.key?(@field)
        @upload = Upload.new(@field, @request)
        @upload.value
      else
        raise Error unless @request.media_type == "application/json"
        Fields.normalize(@field, @request.request_parameters["value"])
      end
    end

    def ensure_current_order(value)
      number = case @field
      when "modelContractValue"
        JSON.parse(value).fetch("number")
      when "orderPayment"
        @request.request_parameters.fetch("orderNumber", "")
      when *Fields::ORDER_FILES, *Fields::ORDER_DATES
        URI::DEFAULT_PARSER.unescape(@request.headers["X-Order-Number"].to_s)
      else
        return
      end
      Error.conflict! unless number == @order.number.to_s
    end

    # A draft belongs to one product. Numbered orders can be shared within a supplier.
    def switch_order(number)
      orders = @product.supplier.purchase_orders
      target = orders.lock.find_by(number: number) if number
      if @order.number.nil? && !target
        @order.update!(number: number)
        return
      end
      target ||= orders.create!(number: number)
      if @order.number.nil?
        overlapping = @order.revisions.where(field: target.revisions.select(:field)).exists?
        Error.conflict! if overlapping
        @order.revisions.update_all(owner_id: target.id)
      end
      @product.update!(purchase_order: target)
      @order.destroy! if @order.number.nil?
    end

    def apply_final_name(value, previous)
      original = latest(@product, "name")&.value.to_s
      before = previous&.value.presence || original
      after = value.presence || original
      date = latest(@product, "namedOn")
      if value.present? && date&.value.blank?
        @product.revisions.create!(field: "namedOn", version: (date&.version || 0) + 1,
          value: Time.current.in_time_zone("America/Sao_Paulo").to_date.iso8601, author: @user.email)
      end
      return if before.blank? || before == after

      # Older drop rows carry a name only. Never guess between homonymous products.
      key = before.strip.downcase
      others = Revision.where(owner_type: "Product", field: %w[name finalName]).where.not(owner_id: @product.id)
      return if others.where("LOWER(TRIM(revisions.value)) = ?", key).exists?

      Drop.order(:id).lock.each do |drop|
        payload = drop.payload.deep_dup
        rows = payload.fetch("products", [])
        item = rows.find { |row| row["name"].strip.downcase == key }
        next unless item
        next if rows.any? { |row| row != item && row["name"].strip.downcase == after.downcase }

        item["name"] = after
        drop.update!(payload: payload, version: drop.version + 1)
      end
    end

    def recalculate
      cost = latest(@product, "cost")&.value.presence
      factor = latest(@product, "factor")&.value.presence || "5"
      price = cost ? Fields.format_amount(BigDecimal(cost) * BigDecimal(factor)) : ""
      previous = latest(@product, "retailPrice")
      return if price == previous&.value.to_s
      @product.revisions.create!(field: "retailPrice", version: (previous&.version || 0) + 1,
        value: price, author: @user.email)
    end
  end
end
