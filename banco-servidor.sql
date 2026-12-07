-- CreateTable
USE `20262m_prj5_condominio_financeiro`;
CREATE TABLE `cobranca` (
    `cobranca_id` INTEGER UNSIGNED NOT NULL AUTO_INCREMENT,
    `imovel_id` INTEGER UNSIGNED NOT NULL,
    `cobranca_descricao` VARCHAR(255) NULL,
    `cobranca_competencia` DATE NOT NULL,
    `cobranca_valor` DECIMAL(10, 2) NOT NULL,
    `cobranca_vencimento` DATE NOT NULL,
    `cobranca_tipo` ENUM('PENDENTE', 'PAGO', 'VENCIDO', 'CANCELADO') NOT NULL DEFAULT 'PENDENTE',
    `cobranca_data_criacao` TIMESTAMP(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),
    `cobranca_status` INTEGER NULL,

    INDEX `idx_cobranca_imovel`(`imovel_id`),
    INDEX `idx_cobranca_tipo`(`cobranca_tipo`),
    INDEX `idx_cobranca_vencimento`(`cobranca_vencimento`),
    UNIQUE INDEX `uk_cobranca_imovel_competencia`(`imovel_id`, `cobranca_competencia`),
    PRIMARY KEY (`cobranca_id`)
) ENGINE=InnoDB ROW_FORMAT=DYNAMIC DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `boleto` (
    `boleto_id` INTEGER UNSIGNED NOT NULL AUTO_INCREMENT,
    `cobranca_id` INTEGER UNSIGNED NOT NULL,
    `boleto_codigo_barras` VARCHAR(255) NULL,
    `boleto_linha_digitavel` VARCHAR(255) NULL,
    `boleto_url_pdf` VARCHAR(500) NULL,
    `boleto_data_emissao` TIMESTAMP(0) NOT NULL DEFAULT CURRENT_TIMESTAMP(0),
    `boleto_status` INTEGER NULL,

    UNIQUE INDEX `uk_cobranca`(`cobranca_id`),
    UNIQUE INDEX `uk_boleto_linha_digitavel`(`boleto_linha_digitavel`),
    INDEX `idx_boleto_codigo_barras`(`boleto_codigo_barras`),
    PRIMARY KEY (`boleto_id`)
) ENGINE=InnoDB ROW_FORMAT=DYNAMIC DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `pagamento` (
    `pagamento_id` INTEGER UNSIGNED NOT NULL AUTO_INCREMENT,
    `cobrancas_id` INTEGER UNSIGNED NOT NULL,
    `pagamento_valor_pago` DECIMAL(10, 2) NOT NULL,
    `pagamento_data_pagamento` TIMESTAMP(0) NOT NULL,
    `pagamento_forma_pagamento` ENUM('PIX', 'BOLETO', 'CARTAO', 'TRANSFERENCIA', 'DINHEIRO', 'OUTRO') NOT NULL,
    `pagamento_observacao` TEXT NULL,
    `pagamento_status` INTEGER NULL,

    INDEX `idx_cobranca`(`cobrancas_id`),
    INDEX `idx_pagamento_data`(`pagamento_data_pagamento`),
    PRIMARY KEY (`pagamento_id`)
) ENGINE=InnoDB ROW_FORMAT=DYNAMIC DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `receita` (
    `receita_id` INTEGER UNSIGNED NOT NULL AUTO_INCREMENT,
    `receita_descricao` VARCHAR(255) NULL,
    `receita_valor` DECIMAL(10, 2) NOT NULL,
    `receita_data_receita` DATE NOT NULL,
    `receita_categoria` VARCHAR(100) NULL,
    `receita_status` INTEGER NULL,

    INDEX `idx_receita_data`(`receita_data_receita`),
    PRIMARY KEY (`receita_id`)
) ENGINE=InnoDB ROW_FORMAT=DYNAMIC DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `despesa` (
    `despesa_id` INTEGER UNSIGNED NOT NULL AUTO_INCREMENT,
    `despesa_descricao` VARCHAR(255) NULL,
    `despesa_valor` DECIMAL(10, 2) NOT NULL,
    `despesa_data_despesa` DATE NOT NULL,
    `despesa_categoria` VARCHAR(100) NULL,
    `despesa_status` INTEGER NULL,
    `despesa_fornecedor` VARCHAR(150) NULL,

    INDEX `idx_despesa_data`(`despesa_data_despesa`),
    PRIMARY KEY (`despesa_id`)
) ENGINE=InnoDB ROW_FORMAT=DYNAMIC DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `boleto` ADD CONSTRAINT `fk_cobranca` FOREIGN KEY (`cobranca_id`) REFERENCES `cobranca`(`cobranca_id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `pagamento` ADD CONSTRAINT `fk_cobrancas` FOREIGN KEY (`cobrancas_id`) REFERENCES `cobranca`(`cobranca_id`) ON DELETE CASCADE ON UPDATE CASCADE;

