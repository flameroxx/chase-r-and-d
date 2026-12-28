require "bigdecimal"

module Portal
  module Fields
    SCHEDULE = %w[try1 try2 try3 namedOn registeredOn sentOn photoReceived launchedOn
                  techApproval techDue pilot1 pilot2 pilot3 pilot2Due pilot3Due pilotApproval
                  pilotApprovalDue finalReceived].freeze
    ORDER_DATES = %w[contractDate paymentDate contractDue paymentDue revisedDelivery].freeze
    ORDER_FILES = %w[contractFile plannerFile].freeze
    SHARED = (ORDER_DATES + ORDER_FILES + %w[orderPayment]).freeze
    PRIVATE = (%w[modelContractValue productLevels orderMoq factor retailPrice levelScore
                  orderNumber orderPayment] + ORDER_FILES).freeze
    LOCKED = (%w[name gender finalName collection launch status sketch developmentYear setName
                 setPiece techApproval pilotApproval developmentType pilotCount try1 try2 try3
                 namedOn registeredOn sentOn launchedOn] + ORDER_DATES + PRIVATE).freeze
    SUMMARY = (%w[developmentType pilotCount name gender finalName productLevels levelScore cost
                  moq status launch collection delivery sketch developmentYear setName setPiece
                  sampleDate orderNumber modelContractValue notes launchPlan] + SCHEDULE + ORDER_DATES).freeze
    ALL = (SUMMARY + PRIVATE + %w[launchPlan fitting color sizes material next notes photo tech]).uniq.freeze
    DATES = (SCHEDULE + ORDER_DATES + %w[sampleDate delivery launch]).freeze
    STAGES = ["Em Desenvolvimento", "Aguardando Piloto", "Pedido Colocado", "Lançado", "Cancelado"].freeze
    LEVELS = %w[Premium Standard Basic].freeze
    CHOICES = {
      "gender" => ["", "Feminino", "Masculino"], "developmentType" => %w[Casual Fitness],
      "pilotCount" => %w[1 2 3], "status" => STAGES, "productLevels" => ["", *LEVELS],
      "levelScore" => ["", *%w[1 2 3 4 5]]
    }.freeze
    FORMATS = {
      "moq" => /\A(?:\d{1,9}(?: por cor)?)?\z/i,
      "factor" => /\A\d{1,6}(?:\.\d{1,6})?\z/,
      "developmentYear" => /\A(?:[1-9]\d{3})?\z/
    }.freeze

    module_function

    def normalize(field, value)
      raise Error unless value.is_a?(String)
      return Launch.plan(parse_object(value)).to_json if field == "launchPlan"
      raise Error if value.size > 3000
      text = value.strip
      raise Error if CHOICES.key?(field) && !CHOICES[field].include?(text)
      raise Error if FORMATS.key?(field) && !FORMATS[field].match?(text)
      raise Error if field == "name" && text.blank?
      raise Error if field == "finalName" && text.length > 200
      raise Error if field == "orderNumber" && text.length > 100
      return date(text) if DATES.include?(field)

      case field
      when "cost"
        raise Error if text.split(".").first.to_s.length > 9
        money(text)
      when "orderPayment"
        payment(parse_object(text))
      when "modelContractValue"
        data = parse_object(text)
        number = data.fetch("number", nil)
        raise Error unless number.is_a?(String) && number.strip.length.between?(1, 100)
        { number: number.strip, amount: money(data["amount"]) }.to_json
      else
        text
      end
    end

    def date(text)
      return "" if text == ""
      raise Error unless text.is_a?(String) && /\A\d{4}-\d{2}-\d{2}\z/.match?(text)
      Date.iso8601(text).iso8601
    rescue Date::Error
      raise Error, "Data inválida."
    end

    def parse_object(text)
      data = JSON.parse(text)
      raise Error unless data.is_a?(Hash)
      data
    rescue JSON::ParserError
      raise Error
    end

    def money(value)
      return "" if value == ""
      raise Error unless value.is_a?(String) && /\A\d{1,10}(?:\.\d{1,2})?\z/.match?(value)
      format_amount(BigDecimal(value))
    end

    def format_amount(decimal)
      cents = (decimal * 100).round(0, BigDecimal::ROUND_HALF_UP).to_i
      format("%d.%02d", *cents.divmod(100))
    end

    def payment(data)
      total = money(data["total"])
      first = money(data.fetch("first", ""))
      second = money(data.fetch("second", ""))
      fields = { total: total }
      if first.present? || second.present?
        paid = format_amount(BigDecimal(first.presence || "0") + BigDecimal(second.presence || "0"))
        fields.merge!(first: first, second: second)
      else
        paid = money(data["paid"])
      end
      if total.present? && paid.present? && BigDecimal(paid) > BigDecimal(total)
        raise Error, "O valor pago supera o valor do pedido."
      end
      fields.merge(paid: paid).to_json
    end

    def pending(values, source)
      level = values["productLevels"]
      if level.to_s.include?("\n") && source.is_a?(Array)
        cells = source.index_by { |row| row["col"] }
        costs = cells.dig("N", "values") || []
        levels = cells.dig("J", "values") || []
        if costs.size == 1
          level = levels.find { |cell, _| cell[1..] == costs.first.first[1..] }&.last
        end
      end
      missing = %w[finalName cost moq].select { |key| values[key].blank? }
      missing << "productLevels" unless LEVELS.include?(level)
      missing << "levelScore" unless /\A[1-5]\z/.match?(values["levelScore"].to_s)
      missing
    end
  end
end
